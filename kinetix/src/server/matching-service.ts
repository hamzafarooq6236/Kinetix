import "server-only";
import { z } from "zod";
import type {
  InvitationKind,
  InvitationStatus,
  MatchCandidate,
  MatchRun,
  Prisma,
} from "@/generated/prisma/client";
import { submitAiJob } from "@/server/ai-service";
import { AUDIT_ACTIONS } from "@/server/audit-service";
import { db } from "@/server/infra/db";
import { sendProjectInvitationEmail } from "@/server/infra/email";
import { getEnv } from "@/server/infra/env";
import { logWarn } from "@/server/infra/logger";
import {
  buildCap03InputForRun,
  coerceSkillMatches,
  createAndQueueMatchRun,
  finalizeMatchExplanationForJob,
  lockMatching,
} from "@/server/infra/match-store";
import { verifyCanCreateOrPublishPrd } from "@/server/onboarding-service";
import {
  DEFAULT_BUDGET_FIT_SCORE,
  DEFAULT_REPUTATION_SCORE,
  MATCH_FACTOR_LABELS,
  MATCH_FACTOR_ORDER,
  MATCH_FORMULA_VERSION,
  MIN_MATCH_TOTAL,
  PRIORITY_INVITATION_LIMIT,
  R14_WEIGHTS,
  SKILL_SIMILARITY_GATE,
  type MatchFactorKey,
  type SkillMatch,
} from "@/server/rules/matching";

/**
 * MatchingService (Module 3 / Ticket #18): the Client's Talent Dossier and the Freelancer side
 * of invitations. Scores are computed only by the AG-02 worker (`src/worker/matching-runtime.ts`);
 * this service reads them, records Client decisions/feedback, sends Client-initiated invitations
 * and never awards a contract.
 *
 * Seams:
 * - Talent Dossier (`/projects/[id]/talent`, `/api/projects/[id]/matching/*`):
 *   `getTalentDossier`, `requestMatchRerun`, `decideMatchCandidate`, `inviteMatchCandidate`,
 *   `retryMatchExplanation`.
 * - Freelancer opportunities (#19): `listFreelancerInvitations`, `respondToInvitation`,
 *   `getFreelancerMatchBreakdown`.
 */

export type MatchingServiceErrorCode =
  | "PROJECT_NOT_FOUND"
  | "NOT_PUBLISHED"
  | "CLIENT_GATE"
  | "RUN_NOT_FOUND"
  | "CANDIDATE_NOT_FOUND"
  | "CANDIDATE_REJECTED"
  | "ALREADY_INVITED"
  | "EXPLANATION_NOT_RETRYABLE"
  | "INVITATION_NOT_FOUND"
  | "INVITATION_ALREADY_ANSWERED"
  | "MATCHING_QUEUE_UNAVAILABLE"
  | "INVALID_INPUT";

export class MatchingServiceError extends Error {
  readonly code: MatchingServiceErrorCode;
  readonly status: number;

  constructor(code: MatchingServiceErrorCode, status: number, message: string) {
    super(message);
    this.name = "MatchingServiceError";
    this.code = code;
    this.status = status;
  }
}

// ── DTOs ────────────────────────────────────────────────────────────────────

export interface MatchFactorDto {
  key: MatchFactorKey;
  label: string;
  /** Weight as a fraction (0.5, 0.15, ...). */
  weight: number;
  /** Factor score 0..100. */
  score: number;
  /** score × weight: this factor's contribution to the total. */
  contribution: number;
  isDefault: boolean;
  /** Honest label for a constant default (null when measured). */
  defaultNote: string | null;
}

export interface MatchBreakdownDto {
  rank: number;
  total: number;
  factors: MatchFactorDto[];
  skillMatches: SkillMatch[];
  relevantCredentialCount: number;
  explanation: string | null;
}

export interface InvitationSummaryDto {
  id: string;
  kind: InvitationKind;
  status: InvitationStatus;
  creditExempt: boolean;
  rank: number | null;
  matchRunNumber: number;
  sentAt: string;
  respondedAt: string | null;
}

export interface DossierCandidateDto extends MatchBreakdownDto {
  accountId: string;
  displayName: string;
  avatarUrl: string | null;
  headline: string;
  availability: string | null;
  decision: "Shortlisted" | "Rejected" | null;
  decisionFeedback: string | null;
  invitation: InvitationSummaryDto | null;
}

export interface MatchRunSummaryDto {
  id: string;
  runNumber: number;
  trigger: "Publication" | "Rerun";
  status: "Queued" | "Running" | "Completed" | "Failed";
  prdVersionNumber: number;
  poolCount: number;
  eligibleCount: number;
  candidateCount: number;
  invitedCount: number;
  exclusions: Record<string, number>;
  explanationStatus: "NotRequested" | "Pending" | "Completed" | "Failed";
  explanationJobId: string | null;
  explanationNeedsReview: boolean;
  explanationErrorCode: string | null;
  errorCode: string | null;
  errorMessage: string | null;
  createdAt: string;
  completedAt: string | null;
}

export interface TalentDossierDto {
  project: { id: string; title: string };
  publishedVersion: { id: string; number: number } | null;
  formula: {
    version: string;
    weights: typeof R14_WEIGHTS;
    minTotal: number;
    skillGate: number;
    priorityInvitationLimit: number;
  };
  /** Most recent run of any status (drives queued / running / failed states). */
  latestRun: MatchRunSummaryDto | null;
  /** Most recent Completed run: the ranking shown. */
  displayedRun: MatchRunSummaryDto | null;
  runs: MatchRunSummaryDto[];
  candidates: DossierCandidateDto[];
  /** Priority invitations sent by the displayed run (for "n/5 invited"). */
  displayedRunPriorityInvites: number;
  totalInvitations: number;
  canRerun: boolean;
  rerunBlockedReason: string | null;
}

const REPUTATION_DEFAULT_NOTE = `Default ${DEFAULT_REPUTATION_SCORE} · no delivered projects yet`;
const BUDGET_FIT_DEFAULT_NOTE = `Default ${DEFAULT_BUDGET_FIT_SCORE} · minimum budget within project budget (constant in Increment 1)`;

function toBreakdown(c: MatchCandidate): MatchBreakdownDto {
  const scores: Record<MatchFactorKey, number> = {
    relevance: c.relevance,
    verification: c.verification,
    reputation: c.reputation,
    availability: c.availability,
    budgetFit: c.budgetFit,
  };
  const factors = MATCH_FACTOR_ORDER.map((key) => {
    const isDefault =
      (key === "reputation" && c.reputationIsDefault) || (key === "budgetFit" && c.budgetFitIsDefault);
    return {
      key,
      label: MATCH_FACTOR_LABELS[key],
      weight: R14_WEIGHTS[key],
      score: scores[key],
      contribution: Math.round(scores[key] * R14_WEIGHTS[key] * 100) / 100,
      isDefault,
      defaultNote: !isDefault ? null : key === "reputation" ? REPUTATION_DEFAULT_NOTE : BUDGET_FIT_DEFAULT_NOTE,
    };
  });
  return {
    rank: c.rank,
    total: c.total,
    factors,
    skillMatches: coerceSkillMatches(c.skillMatches),
    relevantCredentialCount: c.relevantCredentialCount,
    explanation: c.explanation,
  };
}

function coerceExclusions(raw: Prisma.JsonValue): Record<string, number> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw)) if (typeof v === "number") out[k] = v;
  return out;
}

function toRunSummary(run: MatchRun): MatchRunSummaryDto {
  return {
    id: run.id,
    runNumber: run.runNumber,
    trigger: run.trigger,
    status: run.status,
    prdVersionNumber: run.prdVersionNumber,
    poolCount: run.poolCount,
    eligibleCount: run.eligibleCount,
    candidateCount: run.candidateCount,
    invitedCount: run.invitedCount,
    exclusions: coerceExclusions(run.exclusions),
    explanationStatus: run.explanationStatus,
    explanationJobId: run.explanationJobId,
    explanationNeedsReview: run.explanationNeedsReview,
    explanationErrorCode: run.explanationErrorCode,
    errorCode: run.errorCode,
    errorMessage: run.errorMessage,
    createdAt: run.createdAt.toISOString(),
    completedAt: run.completedAt?.toISOString() ?? null,
  };
}

const idSchema = z.string().trim().min(1).max(64);

function parseId(value: unknown, code: MatchingServiceErrorCode, message: string): string {
  const parsed = idSchema.safeParse(value);
  if (!parsed.success) throw new MatchingServiceError(code, 404, message);
  return parsed.data;
}

async function loadOwnedProject(accountId: string, projectId: string) {
  const id = parseId(projectId, "PROJECT_NOT_FOUND", "Project not found.");
  const project = await db.project.findFirst({
    where: { id, ownerId: accountId },
    select: {
      id: true,
      ownerId: true,
      title: true,
      versions: {
        where: { status: "Published" },
        select: { id: true, number: true, content: true },
        take: 1,
      },
    },
  });
  if (!project) throw new MatchingServiceError("PROJECT_NOT_FOUND", 404, "Project not found.");
  return { ...project, published: project.versions[0] ?? null };
}

// ── Talent Dossier ──────────────────────────────────────────────────────────

export async function getTalentDossier(accountId: string, projectId: string): Promise<TalentDossierDto> {
  const project = await loadOwnedProject(accountId, projectId);

  let runs = await db.matchRun.findMany({
    where: { projectId: project.id },
    orderBy: { runNumber: "desc" },
    take: 20,
  });
  // Reconcile a CAP-03 explanation whose job finished while nobody was watching.
  for (const run of runs) {
    if (run.explanationStatus === "Pending" && run.explanationJobId) {
      await finalizeMatchExplanationForJob(run.explanationJobId);
    }
  }
  if (runs.some((r) => r.explanationStatus === "Pending")) {
    runs = await db.matchRun.findMany({
      where: { projectId: project.id },
      orderBy: { runNumber: "desc" },
      take: 20,
    });
  }

  const latestRun = runs[0] ?? null;
  const displayedRun = runs.find((r) => r.status === "Completed") ?? null;

  const candidates = displayedRun
    ? await db.matchCandidate.findMany({ where: { matchRunId: displayedRun.id }, orderBy: { rank: "asc" } })
    : [];
  const accountIds = candidates.map((c) => c.accountId);
  const [accounts, decisions, invitations] = await Promise.all([
    db.account.findMany({
      where: { id: { in: accountIds } },
      select: {
        id: true,
        displayName: true,
        avatarUrl: true,
        freelancerProfile: { select: { headline: true, availability: true } },
      },
    }),
    db.matchDecision.findMany({ where: { projectId: project.id } }),
    db.priorityInvitation.findMany({
      where: { projectId: project.id },
      include: { matchRun: { select: { runNumber: true } } },
    }),
  ]);
  const accountById = new Map(accounts.map((a) => [a.id, a]));
  const decisionById = new Map(decisions.map((d) => [d.accountId, d]));
  const invitationById = new Map(invitations.map((i) => [i.accountId, i]));

  const dossierCandidates: DossierCandidateDto[] = candidates.map((c) => {
    const account = accountById.get(c.accountId);
    const decision = decisionById.get(c.accountId);
    const invitation = invitationById.get(c.accountId);
    return {
      ...toBreakdown(c),
      accountId: c.accountId,
      displayName: account?.displayName ?? "Freelancer",
      avatarUrl: account?.avatarUrl ?? null,
      headline: account?.freelancerProfile?.headline ?? "",
      availability: account?.freelancerProfile?.availability ?? null,
      decision: decision?.decision ?? null,
      decisionFeedback: decision?.feedback ?? null,
      invitation: invitation
        ? {
            id: invitation.id,
            kind: invitation.kind,
            status: invitation.status,
            creditExempt: invitation.creditExempt,
            rank: invitation.rank,
            matchRunNumber: invitation.matchRun.runNumber,
            sentAt: invitation.sentAt.toISOString(),
            respondedAt: invitation.respondedAt?.toISOString() ?? null,
          }
        : null,
    };
  });

  const gate = await verifyCanCreateOrPublishPrd(accountId).catch(() => ({ allowed: false as const, message: "" }));
  const active = latestRun && (latestRun.status === "Queued" || latestRun.status === "Running");
  const rerunBlockedReason = !project.published
    ? "Publish the PRD to run matching."
    : !gate.allowed
      ? "Your Client account cannot run matching right now."
      : active
        ? "A match run is already in progress."
        : null;

  return {
    project: { id: project.id, title: project.title },
    publishedVersion: project.published ? { id: project.published.id, number: project.published.number } : null,
    formula: {
      version: MATCH_FORMULA_VERSION,
      weights: R14_WEIGHTS,
      minTotal: MIN_MATCH_TOTAL,
      skillGate: SKILL_SIMILARITY_GATE,
      priorityInvitationLimit: PRIORITY_INVITATION_LIMIT,
    },
    latestRun: latestRun ? toRunSummary(latestRun) : null,
    displayedRun: displayedRun ? toRunSummary(displayedRun) : null,
    runs: runs.map(toRunSummary),
    candidates: dossierCandidates,
    displayedRunPriorityInvites: displayedRun
      ? invitations.filter((i) => i.matchRunId === displayedRun.id && i.kind === "Priority").length
      : 0,
    totalInvitations: invitations.length,
    canRerun: rerunBlockedReason === null,
    rerunBlockedReason,
  };
}

// ── Client actions ──────────────────────────────────────────────────────────

/** Explicit Client re-run: a new versioned MatchRun on the currently published PRD version. */
export async function requestMatchRerun(
  accountId: string,
  projectId: string,
): Promise<{ run: MatchRunSummaryDto; deduplicated: boolean }> {
  const project = await loadOwnedProject(accountId, projectId);
  if (!project.published) {
    throw new MatchingServiceError("NOT_PUBLISHED", 409, "Publish the PRD before running matching.");
  }
  const gate = await verifyCanCreateOrPublishPrd(accountId);
  if (!gate.allowed) throw new MatchingServiceError("CLIENT_GATE", 403, gate.message);

  const result = await createAndQueueMatchRun({
    projectId: project.id,
    prdVersionId: project.published.id,
    prdVersionNumber: project.published.number,
    trigger: "Rerun",
    requestedById: accountId,
  });
  if (result.created && !result.queued) {
    throw new MatchingServiceError(
      "MATCHING_QUEUE_UNAVAILABLE",
      503,
      "The matching queue is unavailable. Try again shortly.",
    );
  }
  return { run: toRunSummary(result.run), deduplicated: !result.created };
}

const FEEDBACK_MAX = 1000;

const decisionInput = z
  .object({
    decision: z.enum(["shortlist", "reject"]),
    feedback: z.string().trim().max(FEEDBACK_MAX).optional(),
  })
  .strict();

const inviteInput = z
  .object({
    feedback: z.string().trim().max(FEEDBACK_MAX).optional(),
  })
  .strict();

function parseOrThrow<T>(schema: z.ZodType<T>, raw: unknown, message: string): T {
  const parsed = schema.safeParse(raw ?? {});
  if (!parsed.success) throw new MatchingServiceError("INVALID_INPUT", 400, message);
  return parsed.data;
}

async function findCandidateInProject(projectId: string, candidateAccountId: string, completedOnly = true) {
  return db.matchCandidate.findFirst({
    where: {
      accountId: candidateAccountId,
      matchRun: { projectId, ...(completedOnly ? { status: "Completed" } : {}) },
    },
    orderBy: { matchRun: { runNumber: "desc" } },
    include: { matchRun: { select: { id: true, runNumber: true, prdVersionId: true } } },
  });
}

/** Shortlist or reject a ranked candidate, with optional feedback. Never touches invitations. */
export async function decideMatchCandidate(
  accountId: string,
  projectId: string,
  candidateAccountId: string,
  rawInput: unknown,
): Promise<{ decision: "Shortlisted" | "Rejected"; feedback: string | null }> {
  const input = parseOrThrow(decisionInput, rawInput, "Choose shortlist or reject; feedback is at most 1000 characters.");
  const project = await loadOwnedProject(accountId, projectId);
  const candidateId = parseId(candidateAccountId, "CANDIDATE_NOT_FOUND", "Candidate not found.");
  const candidate = await findCandidateInProject(project.id, candidateId);
  if (!candidate) throw new MatchingServiceError("CANDIDATE_NOT_FOUND", 404, "Candidate not found in any match run.");

  const decision = input.decision === "shortlist" ? "Shortlisted" : "Rejected";
  const feedback = input.feedback ? input.feedback : null;
  await db.$transaction(async (tx) => {
    await lockMatching(tx, project.id);
    await tx.matchDecision.upsert({
      where: { projectId_accountId: { projectId: project.id, accountId: candidateId } },
      create: { projectId: project.id, accountId: candidateId, decision, feedback },
      update: { decision, feedback, decidedAt: new Date() },
    });
    await tx.matchFeedback.create({
      data: {
        projectId: project.id,
        matchRunId: candidate.matchRun.id,
        accountId: candidateId,
        actorId: accountId,
        action: decision,
        feedback,
      },
    });
    await tx.auditEvent.create({
      data: {
        actorId: accountId,
        action: AUDIT_ACTIONS.MATCH_CANDIDATE_DECIDED,
        targetType: "MatchCandidate",
        targetId: candidate.id,
        reason: feedback,
        detail: { projectId: project.id, accountId: candidateId, decision, matchRunNumber: candidate.matchRun.runNumber },
      },
    });
  });
  return { decision, feedback };
}

/**
 * "Invite more": the Client invites an eligible ranked candidate from the latest completed run.
 * Client invitations are not credit-exempt priority invitations; nothing is awarded.
 */
export async function inviteMatchCandidate(
  accountId: string,
  projectId: string,
  candidateAccountId: string,
  rawInput: unknown,
): Promise<InvitationSummaryDto> {
  const input = parseOrThrow(inviteInput, rawInput, "Feedback is at most 1000 characters.");
  const project = await loadOwnedProject(accountId, projectId);
  if (!project.published) throw new MatchingServiceError("NOT_PUBLISHED", 409, "The PRD is not published.");
  const candidateId = parseId(candidateAccountId, "CANDIDATE_NOT_FOUND", "Candidate not found.");

  const latestCompleted = await db.matchRun.findFirst({
    where: { projectId: project.id, status: "Completed" },
    orderBy: { runNumber: "desc" },
  });
  const candidate = latestCompleted
    ? await db.matchCandidate.findUnique({
        where: { matchRunId_accountId: { matchRunId: latestCompleted.id, accountId: candidateId } },
      })
    : null;
  if (!latestCompleted || !candidate) {
    throw new MatchingServiceError("CANDIDATE_NOT_FOUND", 404, "Only candidates ranked in the latest match run can be invited.");
  }
  const feedback = input.feedback ? input.feedback : null;

  const invitation = await db.$transaction(async (tx) => {
    await lockMatching(tx, project.id);
    const [existing, decision] = await Promise.all([
      tx.priorityInvitation.findUnique({
        where: { projectId_accountId: { projectId: project.id, accountId: candidateId } },
      }),
      tx.matchDecision.findUnique({
        where: { projectId_accountId: { projectId: project.id, accountId: candidateId } },
      }),
    ]);
    if (existing) throw new MatchingServiceError("ALREADY_INVITED", 409, "This candidate is already invited.");
    if (decision?.decision === "Rejected") {
      throw new MatchingServiceError("CANDIDATE_REJECTED", 409, "Shortlist this candidate again before inviting them.");
    }
    const created = await tx.priorityInvitation.create({
      data: {
        projectId: project.id,
        prdVersionId: latestCompleted.prdVersionId,
        matchRunId: latestCompleted.id,
        accountId: candidateId,
        kind: "Manual",
        creditExempt: false,
        rank: candidate.rank,
      },
    });
    await tx.matchFeedback.create({
      data: {
        projectId: project.id,
        matchRunId: latestCompleted.id,
        accountId: candidateId,
        actorId: accountId,
        action: "Invited",
        feedback,
      },
    });
    await tx.notification.create({
      data: {
        accountId: candidateId,
        title: "Project invitation",
        body: `A Client invited you to look at "${project.title}".`,
        link: "/opportunities",
      },
    });
    await tx.auditEvent.create({
      data: {
        actorId: accountId,
        action: AUDIT_ACTIONS.PRIORITY_INVITATION_SENT,
        targetType: "PriorityInvitation",
        targetId: created.id,
        reason: feedback,
        detail: { projectId: project.id, matchRunId: latestCompleted.id, accountId: candidateId, rank: candidate.rank, kind: "Manual" },
      },
    });
    return created;
  });

  const to = await db.account.findUnique({ where: { id: candidateId }, select: { email: true, displayName: true } });
  if (to) {
    await sendProjectInvitationEmail({
      to: to.email,
      displayName: to.displayName,
      invitationId: invitation.id,
      projectTitle: project.title || "Untitled project",
      kind: "Manual",
      creditExempt: false,
      rank: invitation.rank,
      actionUrl: `${getEnv().APP_URL.replace(/\/+$/, "")}/opportunities`,
    }).catch((error) =>
      logWarn("matching.invitation_email_failed", {
        invitationId: invitation.id,
        error: error instanceof Error ? error.message : String(error),
      }),
    );
  }

  return {
    id: invitation.id,
    kind: invitation.kind,
    status: invitation.status,
    creditExempt: invitation.creditExempt,
    rank: invitation.rank,
    matchRunNumber: latestCompleted.runNumber,
    sentAt: invitation.sentAt.toISOString(),
    respondedAt: null,
  };
}

/** Re-requests CAP-03 for a completed run whose explanation failed (standard rate-limited path). */
export async function retryMatchExplanation(
  accountId: string,
  projectId: string,
  runId: string,
): Promise<{ jobId: string; explanationStatus: MatchRunSummaryDto["explanationStatus"] }> {
  const project = await loadOwnedProject(accountId, projectId);
  const id = parseId(runId, "RUN_NOT_FOUND", "Match run not found.");
  const run = await db.matchRun.findFirst({ where: { id, projectId: project.id } });
  if (!run) throw new MatchingServiceError("RUN_NOT_FOUND", 404, "Match run not found.");
  // A Pending explanation without a job id means the worker never handed CAP-03 over.
  const stuck = run.explanationStatus === "Pending" && !run.explanationJobId;
  if (
    run.status !== "Completed" ||
    run.candidateCount === 0 ||
    run.explanationStatus === "Completed" ||
    (run.explanationStatus === "Pending" && !stuck)
  ) {
    throw new MatchingServiceError("EXPLANATION_NOT_RETRYABLE", 409, "This explanation cannot be retried.");
  }
  const input = await buildCap03InputForRun(run.id);
  if (!input) throw new MatchingServiceError("EXPLANATION_NOT_RETRYABLE", 409, "This explanation cannot be retried.");

  const submission = await submitAiJob({ accountId, functionId: "CAP-03", input });
  const status = submission.status === "BudgetExhausted" ? "Failed" : "Pending";
  await db.matchRun.update({
    where: { id: run.id },
    data: {
      explanationJobId: submission.jobId,
      explanationStatus: status,
      explanationErrorCode: status === "Failed" ? "AI_BUDGET_EXHAUSTED" : null,
    },
  });
  const settled = status === "Pending" ? await finalizeMatchExplanationForJob(submission.jobId) : null;
  return { jobId: submission.jobId, explanationStatus: settled?.explanationStatus ?? status };
}

// ── Freelancer side (#19) ───────────────────────────────────────────────────

export interface FreelancerInvitationDto extends InvitationSummaryDto {
  projectId: string;
  projectTitle: string;
  prdVersionId: string;
  declineReason: string | null;
}

export async function listFreelancerInvitations(accountId: string): Promise<FreelancerInvitationDto[]> {
  const rows = await db.priorityInvitation.findMany({
    where: { accountId },
    orderBy: [{ sentAt: "desc" }, { id: "desc" }],
    include: { matchRun: { select: { runNumber: true } } },
  });
  const projects = await db.project.findMany({
    where: { id: { in: rows.map((r) => r.projectId) } },
    select: { id: true, title: true },
  });
  const titles = new Map(projects.map((p) => [p.id, p.title]));
  return rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    status: r.status,
    creditExempt: r.creditExempt,
    rank: r.rank,
    matchRunNumber: r.matchRun.runNumber,
    sentAt: r.sentAt.toISOString(),
    respondedAt: r.respondedAt?.toISOString() ?? null,
    projectId: r.projectId,
    projectTitle: titles.get(r.projectId) ?? "",
    prdVersionId: r.prdVersionId,
    declineReason: r.declineReason,
  }));
}

const respondInput = z
  .object({
    response: z.enum(["acknowledge", "decline"]),
    reason: z.string().trim().max(FEEDBACK_MAX).optional(),
  })
  .strict();

/** The invited Freelancer acknowledges or declines (once). Signals interest only; no contract. */
export async function respondToInvitation(
  accountId: string,
  invitationId: string,
  rawInput: unknown,
): Promise<FreelancerInvitationDto> {
  const input = parseOrThrow(respondInput, rawInput, "Choose acknowledge or decline; the reason is at most 1000 characters.");
  const id = parseId(invitationId, "INVITATION_NOT_FOUND", "Invitation not found.");
  const invitation = await db.priorityInvitation.findFirst({ where: { id, accountId } });
  if (!invitation) throw new MatchingServiceError("INVITATION_NOT_FOUND", 404, "Invitation not found.");
  if (invitation.status !== "Sent") {
    throw new MatchingServiceError("INVITATION_ALREADY_ANSWERED", 409, "You already answered this invitation.");
  }
  const status = input.response === "acknowledge" ? "Acknowledged" : "Declined";
  await db.$transaction(async (tx) => {
    const updated = await tx.priorityInvitation.updateMany({
      where: { id, accountId, status: "Sent" },
      data: {
        status,
        respondedAt: new Date(),
        declineReason: status === "Declined" ? (input.reason ?? null) : null,
      },
    });
    if (updated.count === 0) {
      throw new MatchingServiceError("INVITATION_ALREADY_ANSWERED", 409, "You already answered this invitation.");
    }
    const project = await tx.project.findUnique({ where: { id: invitation.projectId }, select: { ownerId: true, title: true } });
    if (project) {
      await tx.notification.create({
        data: {
          accountId: project.ownerId,
          title: status === "Acknowledged" ? "Invitation acknowledged" : "Invitation declined",
          body: `A candidate ${status === "Acknowledged" ? "acknowledged" : "declined"} your invitation to "${project.title}".`,
          link: `/projects/${invitation.projectId}/talent`,
        },
      });
    }
    await tx.auditEvent.create({
      data: {
        actorId: accountId,
        action: AUDIT_ACTIONS.MATCH_INVITATION_RESPONDED,
        targetType: "PriorityInvitation",
        targetId: id,
        reason: status === "Declined" ? (input.reason ?? null) : null,
        detail: { projectId: invitation.projectId, status },
      },
    });
  });
  const [dto] = (await listFreelancerInvitations(accountId)).filter((i) => i.id === id);
  return dto!;
}

/** The Freelancer's own 5-axis breakdown from the latest completed run of a project (or null). */
export async function getFreelancerMatchBreakdown(
  accountId: string,
  projectId: string,
): Promise<(MatchBreakdownDto & { matchRunNumber: number; prdVersionNumber: number }) | null> {
  const id = parseId(projectId, "PROJECT_NOT_FOUND", "Project not found.");
  const run = await db.matchRun.findFirst({
    where: { projectId: id, status: "Completed" },
    orderBy: { runNumber: "desc" },
  });
  if (!run) return null;
  const candidate = await db.matchCandidate.findUnique({
    where: { matchRunId_accountId: { matchRunId: run.id, accountId } },
  });
  if (!candidate) return null;
  return { ...toBreakdown(candidate), matchRunNumber: run.runNumber, prdVersionNumber: run.prdVersionNumber };
}
