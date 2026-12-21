import { UnrecoverableError, type Job } from "bullmq";
import type { Prisma } from "../generated/prisma/client";
import { type AiProvider, AiProviderError } from "../server/infra/ai-provider";
import type { MatchRunJobData } from "../server/infra/ai-queue";
import { db } from "../server/infra/db";
import { sendProjectInvitationEmail } from "../server/infra/email";
import { getEnv } from "../server/infra/env";
import { logWarn } from "../server/infra/logger";
import { lockMatching, queueMatchExplanation } from "../server/infra/match-store";
import * as vectors from "../server/infra/vector-repository";
import { AI_RUNTIME } from "../server/rules/ai";
import { normalizeSkillText, uniqueNormalizedSkills } from "../server/rules/embedding";
import {
  DEFAULT_BUDGET_FIT_SCORE,
  MATCHING_AUDIT_ACTIONS,
  type MatchExclusionReason,
  type MatchFactors,
  type SemanticSkillHit,
  type SkillMatch,
  checkFreelancerEligibility,
  computeAvailabilityScore,
  computeMatchTotal,
  computeRelevance,
  computeVerificationScore,
  evaluateRequiredSkills,
  rankMatchCandidates,
  selectPriorityInvitees,
} from "../server/rules/matching";
import { computeCompetencySummary } from "../server/rules/passport";
import { coerceStoredPrdContent } from "../server/rules/scoping";
import {
  EmbeddingRuntimeError,
  EmbeddingSession,
  ensureSkillEmbeddings,
} from "./embedding-runtime";

/**
 * AG-02 matching runtime (Module 3 / Ticket #18). Runs inside the BullMQ AI worker (no
 * `server-only`). For one MatchRun:
 *
 * 1. FR-079 eligibility over every Freelancer (owner, admin, inactive, unconfirmed, identity not
 *    approved, incomplete, unavailable, minimum budget above the project budget are excluded).
 * 2. Required skills: exact normalised match, else EXACT cosine (pgvector `<=>` over the eligible
 *    set only, via `findBestSkillSimilarities`) >= 0.50. Required-skill vectors come from the
 *    `textHash + model` cache; only skills some candidate lacks exactly are embedded at all.
 * 3. R14 factors and total; totals < 50 dropped; ties by relevance then account id.
 * 4. One transaction stores the candidates, sends the top-5 credit-exempt priority invitations
 *    (never to candidates already invited to the project or rejected by the Client) and completes
 *    the run. Emails go out afterwards; CAP-03 is queued last and can never fail the run.
 */

export interface MatchingRuntimeDeps {
  provider: () => AiProvider | null;
  now?: () => Date;
  attemptTimeoutMs?: number;
}

export function isMatchRunJobData(data: unknown): data is MatchRunJobData {
  return (data as { kind?: unknown } | null)?.kind === "match";
}

const PROVIDER_FAILURE_CODES: Record<string, string> = {
  rate_limited: "RATE_LIMITED",
  server_error: "PROVIDER_UNAVAILABLE",
  timeout: "TIMEOUT",
  schema_invalid: "PROVIDER_ERROR",
  safety_blocked: "SAFETY_BLOCKED",
  fatal: "PROVIDER_ERROR",
};

function startOfUtcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function decimalToPaisa(value: Prisma.Decimal | null): number | null {
  if (value === null) return null;
  return Math.round(Number(value.toString()) * 100);
}

interface ComputedCandidate {
  accountId: string;
  total: number;
  factors: MatchFactors;
  reputationIsDefault: boolean;
  budgetFitIsDefault: boolean;
  relevantCredentialCount: number;
  skillMatches: SkillMatch[];
}

async function markRunFailed(runId: string, code: string, message: string, now: Date): Promise<void> {
  const run = await db.matchRun.update({
    where: { id: runId },
    data: { status: "Failed", errorCode: code, errorMessage: message, completedAt: now },
  });
  await db.auditEvent.create({
    data: {
      actorId: run.requestedById,
      action: MATCHING_AUDIT_ACTIONS.MATCH_RUN_FAILED,
      targetType: "MatchRun",
      targetId: run.id,
      outcome: "Failure",
      detail: { projectId: run.projectId, runNumber: run.runNumber, errorCode: code },
    },
  });
}

export async function processMatchRunJob(
  deps: MatchingRuntimeDeps,
  job: Job<MatchRunJobData>,
  bullSignal?: AbortSignal,
): Promise<Record<string, unknown>> {
  const now = deps.now ?? (() => new Date());
  const attempt = job.attemptsMade + 1;
  const maxAttempts = job.opts.attempts ?? AI_RUNTIME.attempts;
  const runId = job.data.matchRunId;

  const run = await db.matchRun.findUnique({ where: { id: runId } });
  if (!run) throw new UnrecoverableError(`MatchRun ${runId} not found`);
  if (run.status === "Completed" || run.status === "Failed") return { status: run.status };

  await db.matchRun.update({
    where: { id: runId },
    data: { status: "Running", startedAt: run.startedAt ?? now(), errorCode: null, errorMessage: null },
  });

  let session: EmbeddingSession | null = null;
  try {
    const [version, project] = await Promise.all([
      db.prdVersion.findUnique({ where: { id: run.prdVersionId }, select: { content: true } }),
      db.project.findUnique({ where: { id: run.projectId }, select: { id: true, ownerId: true, title: true } }),
    ]);
    if (!version || !project) {
      await markRunFailed(runId, "PRD_NOT_FOUND", "The PRD version for this run no longer exists.", now());
      throw new UnrecoverableError("PRD_NOT_FOUND");
    }
    const content = coerceStoredPrdContent(version.content);
    const required = uniqueNormalizedSkills(content.requiredSkills);

    // 1. FR-079 eligibility.
    const pool = await db.account.findMany({
      where: { freelancerProfile: { isNot: null } },
      select: {
        id: true,
        isAdmin: true,
        status: true,
        emailVerified: true,
        identityStatus: true,
        freelancerProfile: { select: { status: true, availability: true, minBudget: true, skills: true } },
      },
      orderBy: { id: "asc" },
    });
    const exclusions: Partial<Record<MatchExclusionReason, number>> = {};
    const exclude = (reason: MatchExclusionReason) => {
      exclusions[reason] = (exclusions[reason] ?? 0) + 1;
    };
    const eligible = pool.filter((account) => {
      const verdict = checkFreelancerEligibility({
        accountId: account.id,
        ownerAccountId: project.ownerId,
        isAdmin: account.isAdmin,
        accountStatus: account.status,
        emailVerified: account.emailVerified,
        identityStatus: account.identityStatus,
        profileStatus: account.freelancerProfile?.status ?? null,
        availability: account.freelancerProfile?.availability ?? null,
        minBudgetPaisa: decimalToPaisa(account.freelancerProfile?.minBudget ?? null),
        projectBudgetPaisa: content.budgetPaisa,
      });
      if (!verdict.eligible) exclude(verdict.reason);
      return verdict.eligible;
    });
    const eligibleIds = eligible.map((a) => a.id);

    // 2. Exact cosine over the eligible set, only for required skills someone lacks exactly.
    const semantic = new Map<string, Map<string, SemanticSkillHit>>();
    const needsSemantic = required.filter((skill) =>
      eligible.some((a) => !uniqueNormalizedSkills(a.freelancerProfile?.skills ?? []).includes(skill)),
    );
    let embeddingModel: string | null = null;
    if (eligibleIds.length > 0 && needsSemantic.length > 0) {
      session = await EmbeddingSession.open(
        { provider: deps.provider, now: deps.now, attemptTimeoutMs: deps.attemptTimeoutMs, abortSignal: bullSignal },
        {
          accountId: project.ownerId,
          purpose: "match-run",
          target: { projectId: project.id, matchRunId: run.id },
          jobKey: `match-${run.id}`,
          attempt,
        },
      );
      embeddingModel = session.model;
      const requiredVectors = await ensureSkillEmbeddings(session, needsSemantic);
      for (const skill of needsSemantic) {
        const vector = requiredVectors.get(skill);
        if (!vector) continue;
        const hits = await vectors.findBestSkillSimilarities({
          vector,
          model: session.model,
          accountIds: eligibleIds,
        });
        for (const hit of hits) {
          const perAccount = semantic.get(hit.accountId) ?? new Map<string, SemanticSkillHit>();
          perAccount.set(skill, { skill: normalizeSkillText(hit.skill), similarity: hit.similarity });
          semantic.set(hit.accountId, perAccount);
        }
      }
    }

    // 3. R14 factors.
    const today = startOfUtcDay(now());
    const credentials = eligibleIds.length
      ? await db.competenceEvidence.findMany({
          where: {
            accountId: { in: eligibleIds },
            status: "Approved",
            OR: [{ expiryDate: null }, { expiryDate: { gte: today } }],
          },
          select: { accountId: true, title: true, issuer: true, skills: true, expiryDate: true, status: true },
        })
      : [];
    const credentialsByAccount = new Map<string, typeof credentials>();
    for (const c of credentials) {
      const list = credentialsByAccount.get(c.accountId) ?? [];
      list.push(c);
      credentialsByAccount.set(c.accountId, list);
    }

    const computed: ComputedCandidate[] = [];
    for (const account of eligible) {
      const profile = account.freelancerProfile!;
      const gate = evaluateRequiredSkills({
        requiredSkills: required,
        declaredSkills: profile.skills,
        semanticBest: semantic.get(account.id) ?? new Map(),
      });
      if (!gate.passed) {
        exclude("SKILL_GATE");
        continue;
      }
      const own = credentialsByAccount.get(account.id) ?? [];
      const relevantSkills = new Set([
        ...required,
        ...gate.matches.map((m) => m.matchedSkill).filter((s): s is string => Boolean(s)),
      ]);
      const relevantCredentialCount = own.filter((c) =>
        c.skills.some((s) => relevantSkills.has(normalizeSkillText(s))),
      ).length;
      const competency = computeCompetencySummary({
        completedProjects: 0,
        approvedCertificates: own,
        now: now(),
      });
      const factors: MatchFactors = {
        relevance: computeRelevance(gate.matches),
        verification: computeVerificationScore({
          identityApproved: account.identityStatus === "Approved",
          hasRelevantCredential: relevantCredentialCount > 0,
        }),
        reputation: competency.reputationScore,
        availability: computeAvailabilityScore(profile.availability) ?? 0,
        budgetFit: DEFAULT_BUDGET_FIT_SCORE,
      };
      computed.push({
        accountId: account.id,
        factors,
        total: computeMatchTotal(factors),
        reputationIsDefault: competency.reputationIsDefault,
        // Increment 1: budget fit is the constant 100 for every eligible profile (labelled default).
        budgetFitIsDefault: true,
        relevantCredentialCount,
        skillMatches: gate.matches,
      });
    }
    const { ranked, belowThreshold } = rankMatchCandidates(computed);
    for (let i = 0; i < belowThreshold.length; i += 1) exclude("TOTAL_BELOW_THRESHOLD");

    // 4. Store, invite and complete atomically.
    const invited = await db.$transaction(async (tx) => {
      await lockMatching(tx, project.id);
      const current = await tx.matchRun.findUnique({ where: { id: run.id }, select: { status: true } });
      if (current?.status !== "Running") return [];

      await tx.matchCandidate.deleteMany({ where: { matchRunId: run.id } });
      if (ranked.length) {
        await tx.matchCandidate.createMany({
          data: ranked.map((c) => ({
            matchRunId: run.id,
            accountId: c.accountId,
            rank: c.rank,
            total: c.total,
            relevance: c.factors.relevance,
            verification: c.factors.verification,
            reputation: c.factors.reputation,
            availability: c.factors.availability,
            budgetFit: c.factors.budgetFit,
            reputationIsDefault: c.reputationIsDefault,
            budgetFitIsDefault: c.budgetFitIsDefault,
            relevantCredentialCount: c.relevantCredentialCount,
            skillMatches: c.skillMatches as unknown as Prisma.InputJsonValue,
          })),
        });
      }

      const [existingInvites, rejections] = await Promise.all([
        tx.priorityInvitation.findMany({ where: { projectId: project.id }, select: { accountId: true } }),
        tx.matchDecision.findMany({
          where: { projectId: project.id, decision: "Rejected" },
          select: { accountId: true },
        }),
      ]);
      const invitees = selectPriorityInvitees({
        rankedAccountIds: ranked.map((c) => c.accountId),
        alreadyInvited: new Set(existingInvites.map((i) => i.accountId)),
        rejected: new Set(rejections.map((r) => r.accountId)),
      });
      const rankOf = new Map(ranked.map((c) => [c.accountId, c.rank]));
      const created = [];
      for (const accountId of invitees) {
        const invitation = await tx.priorityInvitation.create({
          data: {
            projectId: project.id,
            prdVersionId: run.prdVersionId,
            matchRunId: run.id,
            accountId,
            kind: "Priority",
            creditExempt: true,
            rank: rankOf.get(accountId) ?? null,
            sentAt: now(),
          },
        });
        await tx.notification.create({
          data: {
            accountId,
            title: "Priority invitation",
            body: `You ranked #${invitation.rank} for "${project.title || content.title}". This invitation is credit-exempt.`,
            link: "/opportunities",
          },
        });
        await tx.auditEvent.create({
          data: {
            actorId: project.ownerId,
            action: MATCHING_AUDIT_ACTIONS.PRIORITY_INVITATION_SENT,
            targetType: "PriorityInvitation",
            targetId: invitation.id,
            detail: { projectId: project.id, matchRunId: run.id, accountId, rank: invitation.rank, kind: "Priority" },
          },
        });
        created.push(invitation);
      }

      await tx.matchRun.update({
        where: { id: run.id },
        data: {
          status: "Completed",
          completedAt: now(),
          embeddingModel,
          poolCount: pool.length,
          eligibleCount: eligible.length,
          candidateCount: ranked.length,
          invitedCount: created.length,
          exclusions: exclusions as Prisma.InputJsonValue,
          // CAP-03 is requested right after commit; marking it now means a completed run with
          // candidates is never observed without an explanation state.
          explanationStatus: ranked.length > 0 ? "Pending" : "NotRequested",
        },
      });
      await tx.notification.create({
        data: {
          accountId: project.ownerId,
          title: "Talent matching complete",
          body:
            ranked.length > 0
              ? `Match run #${run.runNumber}: ${ranked.length} ranked candidate(s), ${created.length} priority invitation(s) sent.`
              : `Match run #${run.runNumber}: no eligible match. Revise the PRD or re-run matching later.`,
          link: `/projects/${project.id}/talent`,
        },
      });
      await tx.auditEvent.create({
        data: {
          actorId: run.requestedById ?? project.ownerId,
          action: MATCHING_AUDIT_ACTIONS.MATCH_RUN_COMPLETED,
          targetType: "MatchRun",
          targetId: run.id,
          detail: {
            projectId: project.id,
            runNumber: run.runNumber,
            prdVersionNumber: run.prdVersionNumber,
            poolCount: pool.length,
            eligibleCount: eligible.length,
            candidateCount: ranked.length,
            invitedCount: created.length,
            embeddingModel,
          },
        },
      });
      return created;
    });

    await session?.complete({ matchRunId: run.id, candidates: ranked.length });

    // Emails are best-effort and idempotent per invitation; they never fail the run.
    if (invited.length) {
      const recipients = await db.account.findMany({
        where: { id: { in: invited.map((i) => i.accountId) } },
        select: { id: true, email: true, displayName: true },
      });
      const byId = new Map(recipients.map((r) => [r.id, r]));
      const actionUrl = `${getEnv().APP_URL.replace(/\/+$/, "")}/opportunities`;
      for (const invitation of invited) {
        const to = byId.get(invitation.accountId);
        if (!to) continue;
        await sendProjectInvitationEmail({
          to: to.email,
          displayName: to.displayName,
          invitationId: invitation.id,
          projectTitle: project.title || content.title || "Untitled project",
          kind: "Priority",
          creditExempt: true,
          rank: invitation.rank,
          actionUrl,
        }).catch((error) =>
          logWarn("matching.invitation_email_failed", {
            invitationId: invitation.id,
            error: error instanceof Error ? error.message : String(error),
          }),
        );
      }
    }

    if (ranked.length > 0) {
      await queueMatchExplanation(run.id, now).catch(async (error) => {
        logWarn("matching.cap03_queue_failed", {
          matchRunId: run.id,
          error: error instanceof Error ? error.message : String(error),
        });
        await db.matchRun.updateMany({
          where: { id: run.id, explanationStatus: "Pending", explanationJobId: null },
          data: { explanationStatus: "Failed", explanationErrorCode: "AI_QUEUE_UNAVAILABLE" },
        });
      });
    }

    return { status: "Completed", candidates: ranked.length, invited: invited.length };
  } catch (error) {
    if (error instanceof UnrecoverableError) throw error;
    if (error instanceof EmbeddingRuntimeError) {
      await session?.fail(error.code, error.message, true);
      await markRunFailed(runId, error.code, error.message, now());
      throw new UnrecoverableError(`${error.code}: ${error.message}`);
    }
    if (error instanceof AiProviderError) {
      const code = PROVIDER_FAILURE_CODES[error.kind] ?? "PROVIDER_ERROR";
      const retryable = error.kind !== "safety_blocked" && error.kind !== "fatal";
      const final = !retryable || attempt >= maxAttempts;
      await session?.fail(code, error.message, final);
      if (final) {
        await markRunFailed(runId, code, "Skill embeddings could not be computed. Re-run matching later.", now());
        throw new UnrecoverableError(`${code}: ${error.message}`);
      }
      await db.matchRun.update({ where: { id: runId }, data: { status: "Queued", errorCode: code } });
      throw new Error(`Match attempt ${attempt} failed (${error.kind}); retrying.`);
    }
    const message = error instanceof Error ? error.message : "Unknown error";
    if (attempt >= maxAttempts) {
      await session?.fail("PROVIDER_ERROR", message, true);
      await markRunFailed(runId, "MATCHING_ERROR", "Matching failed unexpectedly. Re-run matching to try again.", now());
    } else {
      await db.matchRun.update({ where: { id: runId }, data: { status: "Queued" } });
    }
    throw error;
  }
}
