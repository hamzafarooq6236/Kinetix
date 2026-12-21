import "server-only";
import { z } from "zod";
import type {
  IdentityStatus,
  PrdScreening,
  PrdVersionStatus,
  Prisma,
  Role,
  ScreeningOutcome,
} from "@/generated/prisma/client";
import { AiServiceError, submitAiJob } from "@/server/ai-service";
import { AUDIT_ACTIONS, recordAuditEvent } from "@/server/audit-service";
import { getBudgetRealism } from "@/server/budget-realism-service";
import { getPrdReadiness } from "@/server/clarity-service";
import { requestPrdEmbeddingRefresh } from "@/server/embedding-service";
import { computePrdContentHash } from "@/server/infra/clarity-store";
import { db } from "@/server/infra/db";
import { sendScreeningDecisionEmail } from "@/server/infra/email";
import {
  type EmailTransport,
  getEmailTransport,
} from "@/server/infra/email/transport";
import { getEnv } from "@/server/infra/env";
import {
  type PublishedPrdEmbeddingPayload,
  coerceStoredDeterministicFlags,
  finalizeScreeningForAiJob,
} from "@/server/infra/screening-store";
import { queueMatchRunForPublication } from "@/server/infra/match-store";
import { createNotification } from "@/server/notification-service";
import {
  OnboardingServiceError,
  verifyCanCreateOrPublishPrd,
} from "@/server/onboarding-service";
import {
  type PrdContent,
  ScopingRuleError,
  checkMilestonePlan,
  coerceStoredPrdContent,
  parsePrdContent,
  prdContentEquals,
} from "@/server/rules/scoping";
import {
  type DeterministicScreeningFlag,
  type PublicationPrerequisiteFailure,
  buildCap07Input,
  buildPrdEmbeddingText,
  canVersionSupersedePublished,
  runDeterministicPrdChecks,
  validatePublicationPrerequisites,
} from "@/server/rules/screening";
import {
  VerificationRuleError,
  validateDecisionReason,
} from "@/server/rules/verification";
import {
  type PrdVersionSummaryDto,
  type ProjectStudioDto,
  getProjectStudio,
} from "@/server/scoping-service";

/**
 * PRD publication & CAP-07 screening application service (Module 2, Ticket #16, R09–R12).
 *
 * Seams:
 * - ScopeScribe Studio `banner` slot & Client APIs -> `getProjectPublicationState()`,
 *   `submitPrdForPublication()`, `retryPrdScreening()`, `forkDraftFromHeldVersion()`.
 * - Admin Control Tower (`/admin/queue`) -> `listHeldPrdScreenings()`, `decideHeldPrdScreening()`.
 * - Downstream matching (#18) -> `getProjectPublicationState()` exposes `publishedVersion`
 *   and `latestScreening`; publication triggers non-blocking `requestPrdEmbeddingRefresh()`.
 */

export type PublicationServiceErrorCode =
  | "ACCOUNT_NOT_FOUND"
  | "ADMIN_REQUIRED"
  | "PRD_GATE_LOCKED"
  | "PROJECT_NOT_FOUND"
  | "VERSION_NOT_FOUND"
  | "SCREENING_NOT_FOUND"
  | "INVALID_INPUT"
  | "INVALID_PRD_CONTENT"
  | "INVALID_DECISION"
  | "INVALID_DECISION_REASON"
  | "PUBLICATION_PREREQUISITES_UNMET"
  | "NOT_LATEST_VERSION"
  | "ALREADY_PUBLISHED"
  | "VERSION_HELD"
  | "VERSION_PENDING_RETRY"
  | "VERSION_NOT_HELD"
  | "RETRY_NOT_ALLOWED"
  | "SCREENING_ALREADY_DECIDED"
  | "STALE_HELD_VERSION";

export class PublicationServiceError extends Error {
  readonly code: PublicationServiceErrorCode;
  readonly status: number;
  readonly failures?: PublicationPrerequisiteFailure[];
  readonly gateCode?: string;

  constructor(
    code: PublicationServiceErrorCode,
    status: number,
    message: string,
    opts?: { failures?: PublicationPrerequisiteFailure[]; gateCode?: string },
  ) {
    super(message);
    this.name = "PublicationServiceError";
    this.code = code;
    this.status = status;
    this.failures = opts?.failures;
    this.gateCode = opts?.gateCode;
  }
}

export interface PrdScreeningDto {
  id: string;
  projectId: string;
  prdVersionId: string;
  prdVersionNumber: number;
  aiJobId: string | null;
  configVersionId: string | null;
  outcome: ScreeningOutcome;
  riskScore: number | null;
  confidence: number | null;
  deterministicFlags: DeterministicScreeningFlag[];
  reasonCategories: string[];
  summary: string | null;
  reviewerId: string | null;
  reviewReason: string | null;
  reviewedAt: string | null;
  publishedAt: string | null;
  errorCode: string | null;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PublishedVersionSummaryDto {
  id: string;
  number: number;
  publishedAt: string | null;
  createdAt: string;
}

export interface PublicationPrerequisitesDto {
  hasSavedVersion: boolean;
  draftMatchesLatestVersion: boolean;
  clientGateAllowed: boolean;
  clientGateMessage: string | null;
  milestonePlanOk: boolean;
  milestoneIssues: string[];
  clarityOk: boolean;
  clarityMessage: string;
  budgetRealismOk: boolean;
  budgetRealismMessage: string;
  canSubmitWithAcknowledgment: boolean;
}

export interface ProjectPublicationStateDto {
  projectId: string;
  latestVersion: PrdVersionSummaryDto | null;
  publishedVersion: PublishedVersionSummaryDto | null;
  latestScreening: PrdScreeningDto | null;
  latestVersionScreening: PrdScreeningDto | null;
  draftMatchesLatestVersion: boolean;
  nextVersionNumber: number;
  prerequisites: PublicationPrerequisitesDto;
  isLatestVersionHeld: boolean;
  isLatestVersionPendingRetry: boolean;
  isScreeningPending: boolean;
}

export interface SubmitPublicationInput {
  prdVersionId: string;
  acknowledged: boolean;
}

export interface SubmitPublicationResult {
  publication: ProjectPublicationStateDto;
  screening: PrdScreeningDto;
  aiJobId: string | null;
  queued: boolean;
  deduplicated: boolean;
}

export interface ForkFromHeldResult {
  studio: ProjectStudioDto;
  forkedFromVersionNumber: number;
  nextVersionNumber: number;
}

export interface AdminQueueHeldScreeningItem extends PrdScreeningDto {
  projectTitle: string;
  prdVersionStatus: PrdVersionStatus;
  prdContent: PrdContent;
  currentPublishedVersionNumber: number | null;
  supersededByPublished: boolean;
  client: {
    id: string;
    displayName: string;
    email: string;
    activeRole: Role | null;
    identityStatus: IdentityStatus;
  };
}

export interface DecideHeldScreeningInput {
  adminId: string;
  screeningId: string;
  decision: "Clear" | "KeepHeld";
  reason: string;
}

export interface DecideHeldScreeningDeps {
  emailTransport?: EmailTransport;
  appUrl?: string;
  now?: () => Date;
}

export interface DecideHeldScreeningResult {
  screening: PrdScreeningDto;
  prdVersionStatus: PrdVersionStatus;
  published: boolean;
  auditEventId: string;
  notificationId: string;
  emailMessageId: string;
}

const submitPublicationSchema = z
  .object({
    prdVersionId: z.string().trim().min(1).max(64),
    acknowledged: z.boolean(),
  })
  .strict();

function toScreeningDto(row: PrdScreening): PrdScreeningDto {
  return {
    id: row.id,
    projectId: row.projectId,
    prdVersionId: row.prdVersionId,
    prdVersionNumber: row.prdVersionNumber,
    aiJobId: row.aiJobId,
    configVersionId: row.configVersionId,
    outcome: row.outcome,
    riskScore: row.riskScore,
    confidence: row.confidence,
    deterministicFlags: coerceStoredDeterministicFlags(row.deterministicFlags),
    reasonCategories: row.reasonCategories,
    summary: row.summary,
    reviewerId: row.reviewerId,
    reviewReason: row.reviewReason,
    reviewedAt: row.reviewedAt ? row.reviewedAt.toISOString() : null,
    publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
    errorCode: row.errorCode,
    errorMessage: row.errorMessage,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function triggerPrdEmbeddingRefresh(
  payload: PublishedPrdEmbeddingPayload,
): Promise<void> {
  await requestPrdEmbeddingRefresh(payload);
}

async function assertActiveIsolatedAdmin(adminId: string): Promise<void> {
  if (typeof adminId !== "string" || adminId.trim().length === 0) {
    throw new PublicationServiceError(
      "ADMIN_REQUIRED",
      403,
      "Administrator privileges are required.",
    );
  }
  const actor = await db.account.findUnique({
    where: { id: adminId },
    select: {
      id: true,
      isAdmin: true,
      status: true,
      emailVerified: true,
      activeRole: true,
      clientProfile: { select: { accountId: true } },
      freelancerProfile: { select: { accountId: true } },
    },
  });
  if (
    !actor ||
    !actor.isAdmin ||
    actor.status !== "Active" ||
    !actor.emailVerified ||
    actor.activeRole !== null ||
    actor.clientProfile !== null ||
    actor.freelancerProfile !== null
  ) {
    throw new PublicationServiceError(
      "ADMIN_REQUIRED",
      403,
      "Administrator privileges are required.",
    );
  }
}

async function findDuplicateActivePosting(
  ownerId: string,
  excludeVersionId: string,
  targetContent: PrdContent,
): Promise<{ duplicateProjectId: string; duplicateVersionNumber: number } | null> {
  const targetHash = computePrdContentHash(targetContent);
  const candidates = await db.prdVersion.findMany({
    where: {
      id: { not: excludeVersionId },
      status: { in: ["Published", "Held"] },
      project: { ownerId },
    },
    select: {
      id: true,
      projectId: true,
      number: true,
      content: true,
    },
    orderBy: [{ createdAt: "desc" }],
    take: 100,
  });

  for (const candidate of candidates) {
    const hash = computePrdContentHash(coerceStoredPrdContent(candidate.content));
    if (hash === targetHash) {
      return {
        duplicateProjectId: candidate.projectId,
        duplicateVersionNumber: candidate.number,
      };
    }
  }
  return null;
}

async function checkClientGate(accountId: string) {
  try {
    return await verifyCanCreateOrPublishPrd(accountId);
  } catch (error) {
    if (error instanceof OnboardingServiceError) {
      throw new PublicationServiceError("ACCOUNT_NOT_FOUND", 404, "Account not found.");
    }
    throw error;
  }
}

/**
 * Reads the complete publication & CAP-07 screening state for a project.
 * Reconciles any `Pending` screening whose linked `AiJob` has already reached a terminal state.
 * Clean read seam consumed by ScopeScribe Studio (`banner` slot) and Ticket #18 (AG-02 matching).
 */
export async function getProjectPublicationState(
  projectId: string,
  opts: { accountId?: string } = {},
): Promise<ProjectPublicationStateDto> {
  if (typeof projectId !== "string" || projectId.length === 0 || projectId.length > 64) {
    throw new PublicationServiceError("PROJECT_NOT_FOUND", 404, "Project not found.");
  }

  const loadProject = () =>
    db.project.findFirst({
      where: opts.accountId ? { id: projectId, ownerId: opts.accountId } : { id: projectId },
      select: {
        id: true,
        ownerId: true,
        draft: true,
        versions: {
          orderBy: { number: "asc" },
          select: { id: true, number: true, status: true, createdAt: true, content: true },
        },
      },
    });

  let project = await loadProject();
  if (!project) {
    throw new PublicationServiceError("PROJECT_NOT_FOUND", 404, "Project not found.");
  }

  let latestScreening = await db.prdScreening.findFirst({
    where: { projectId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });

  if (latestScreening?.outcome === "Pending" && latestScreening.aiJobId) {
    const reconciled = await finalizeScreeningForAiJob(latestScreening.aiJobId, {
      onPublished: triggerPrdEmbeddingRefresh,
    });
    if (reconciled) {
      latestScreening = reconciled;
      const refreshed = await loadProject();
      if (refreshed) project = refreshed;
    }
  }

  const latestVersion = project.versions[project.versions.length - 1] ?? null;
  const publishedRow =
    project.versions.find((version) => version.status === "Published") ?? null;

  const [latestVersionScreeningRow, publishedScreeningRow, clientGate, clarity, budgetRealism] =
    await Promise.all([
      latestVersion
        ? db.prdScreening.findFirst({
            where: { projectId, prdVersionId: latestVersion.id },
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          })
        : Promise.resolve(null),
      publishedRow
        ? db.prdScreening.findFirst({
            where: {
              projectId,
              prdVersionId: publishedRow.id,
              outcome: { in: ["Clear", "AdminCleared"] },
            },
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          })
        : Promise.resolve(null),
      verifyCanCreateOrPublishPrd(project.ownerId).catch(() => ({
        allowed: false as const,
        code: "ACCOUNT_RESTRICTED" as const,
        message: "Account could not be verified for publication.",
      })),
      getPrdReadiness(
        projectId,
        latestVersion ? { prdVersionId: latestVersion.id } : {},
      ),
      getBudgetRealism(
        projectId,
        latestVersion ? { prdVersionId: latestVersion.id } : {},
      ),
    ]);

  const draft = coerceStoredPrdContent(project.draft);
  const targetContent = latestVersion
    ? coerceStoredPrdContent(latestVersion.content)
    : draft;
  const draftMatchesLatestVersion =
    latestVersion !== null && prdContentEquals(draft, targetContent);

  const milestoneCheck = checkMilestonePlan(targetContent);
  const prereqWithAck = validatePublicationPrerequisites({
    clientGate,
    acknowledged: true,
    milestoneCheck,
    clarity,
    budgetRealism,
  });

  const isScreeningPending = latestVersionScreeningRow?.outcome === "Pending";
  const isLatestVersionHeld = latestVersion?.status === "Held";
  const isLatestVersionPendingRetry = latestVersion?.status === "PendingRetry";

  const clarityOk = clarity.status === "Completed" && !clarity.stale && clarity.gatePassed;
  const budgetRealismOk =
    budgetRealism.status === "Completed" &&
    !budgetRealism.stale &&
    budgetRealism.rating !== null;

  const canSubmitWithAcknowledgment =
    latestVersion !== null &&
    latestVersion.status === "Saved" &&
    draftMatchesLatestVersion &&
    prereqWithAck.ok &&
    !isScreeningPending;

  return {
    projectId: project.id,
    latestVersion: latestVersion
      ? {
          id: latestVersion.id,
          number: latestVersion.number,
          status: latestVersion.status,
          createdAt: latestVersion.createdAt.toISOString(),
        }
      : null,
    publishedVersion: publishedRow
      ? {
          id: publishedRow.id,
          number: publishedRow.number,
          publishedAt: publishedScreeningRow?.publishedAt
            ? publishedScreeningRow.publishedAt.toISOString()
            : null,
          createdAt: publishedRow.createdAt.toISOString(),
        }
      : null,
    latestScreening: latestScreening ? toScreeningDto(latestScreening) : null,
    latestVersionScreening: latestVersionScreeningRow
      ? toScreeningDto(latestVersionScreeningRow)
      : null,
    draftMatchesLatestVersion,
    nextVersionNumber: (latestVersion?.number ?? 0) + 1,
    prerequisites: {
      hasSavedVersion: latestVersion !== null,
      draftMatchesLatestVersion,
      clientGateAllowed: clientGate.allowed,
      clientGateMessage: clientGate.allowed ? null : clientGate.message,
      milestonePlanOk: milestoneCheck.ok,
      milestoneIssues: milestoneCheck.issues.map((issue) => issue.message),
      clarityOk,
      clarityMessage: clarityOk
        ? `Gate met (${clarity.clearCount}/20 clear, ${clarity.coreClearCount}/14 core).`
        : clarity.gateMessage,
      budgetRealismOk,
      budgetRealismMessage: budgetRealismOk
        ? `Completed (${budgetRealism.label}).`
        : budgetRealism.stale
          ? "CAP-02 budget realism check is outdated for this version."
          : "Run CAP-02 budget realism check before publishing.",
      canSubmitWithAcknowledgment,
    },
    isLatestVersionHeld,
    isLatestVersionPendingRetry,
    isScreeningPending,
  };
}

async function enqueueScreeningAttempt(params: {
  accountId: string;
  projectId: string;
  prdVersion: { id: string; number: number; status: PrdVersionStatus };
  content: PrdContent;
  deterministicFlags: DeterministicScreeningFlag[];
  now: () => Date;
}): Promise<SubmitPublicationResult> {
  const { accountId, projectId, prdVersion, content, deterministicFlags, now } = params;

  const cap07Input = buildCap07Input({
    projectId,
    prdVersionId: prdVersion.id,
    prdVersionNumber: prdVersion.number,
    content,
    deterministicFlags,
  });

  const markPendingRetryRow = async (
    aiJobId: string | null,
    configVersionId: string | null,
    errorCode: string,
    errorMessage: string,
  ): Promise<PrdScreening> => {
    return db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`prd:${projectId}`}))`;
      const currentVersion = await tx.prdVersion.findUnique({
        where: { id: prdVersion.id },
        select: { status: true },
      });
      if (currentVersion && currentVersion.status !== "Published" && currentVersion.status !== "Held") {
        await tx.prdVersion.update({
          where: { id: prdVersion.id },
          data: { status: "PendingRetry" },
        });
      }
      const created = await tx.prdScreening.create({
        data: {
          projectId,
          prdVersionId: prdVersion.id,
          prdVersionNumber: prdVersion.number,
          aiJobId,
          configVersionId,
          outcome: "PendingRetry",
          deterministicFlags: deterministicFlags as unknown as Prisma.InputJsonValue,
          reasonCategories: [],
          errorCode,
          errorMessage,
        },
      });
      await recordAuditEvent(
        {
          actorId: accountId,
          action: AUDIT_ACTIONS.PRD_SCREENING_RETRY_PENDING,
          targetType: "PrdVersion",
          targetId: prdVersion.id,
          outcome: "Failure",
          detail: {
            projectId,
            prdVersionNumber: prdVersion.number,
            screeningId: created.id,
            aiJobId,
            errorCode,
          },
        },
        tx,
      );
      return created;
    });
  };

  let submission;
  try {
    submission = await submitAiJob({
      accountId,
      functionId: "CAP-07",
      input: cap07Input,
    });
  } catch (error) {
    if (error instanceof AiServiceError && error.code === "AI_QUEUE_UNAVAILABLE") {
      const retryRow = await markPendingRetryRow(
        null,
        null,
        error.code,
        error.message,
      );
      const publication = await getProjectPublicationState(projectId, { accountId });
      return {
        publication,
        screening: toScreeningDto(retryRow),
        aiJobId: null,
        queued: false,
        deduplicated: false,
      };
    }
    throw error;
  }

  const aiJob = await db.aiJob.findUnique({
    where: { id: submission.jobId },
    select: { id: true, configVersionId: true },
  });
  const configVersionId = aiJob?.configVersionId ?? null;

  if (submission.deduplicated) {
    const existing = await db.prdScreening.findUnique({
      where: { aiJobId: submission.jobId },
    });
    if (existing) {
      const reconciled =
        existing.outcome === "Pending"
          ? ((await finalizeScreeningForAiJob(submission.jobId, {
              now,
              onPublished: triggerPrdEmbeddingRefresh,
            })) ?? existing)
          : existing;
      const publication = await getProjectPublicationState(projectId, { accountId });
      return {
        publication,
        screening: toScreeningDto(reconciled),
        aiJobId: submission.jobId,
        queued: false,
        deduplicated: true,
      };
    }
  }

  if (submission.status === "BudgetExhausted") {
    const retryRow = await markPendingRetryRow(
      submission.jobId,
      configVersionId,
      "AI_BUDGET_EXHAUSTED",
      "The monthly AI token budget is exhausted. Retry screening once budget is available.",
    );
    const publication = await getProjectPublicationState(projectId, { accountId });
    return {
      publication,
      screening: toScreeningDto(retryRow),
      aiJobId: submission.jobId,
      queued: false,
      deduplicated: false,
    };
  }

  const created = await db.prdScreening.create({
    data: {
      projectId,
      prdVersionId: prdVersion.id,
      prdVersionNumber: prdVersion.number,
      aiJobId: submission.jobId,
      configVersionId,
      outcome: "Pending",
      deterministicFlags: deterministicFlags as unknown as Prisma.InputJsonValue,
      reasonCategories: [],
    },
  });

  // Catch fast-worker completion that may have raced ahead of the PrdScreening insert.
  const settled =
    (await finalizeScreeningForAiJob(submission.jobId, {
      now,
      onPublished: triggerPrdEmbeddingRefresh,
    })) ?? created;

  const publication = await getProjectPublicationState(projectId, { accountId });
  return {
    publication,
    screening: toScreeningDto(settled),
    aiJobId: submission.jobId,
    queued: settled.outcome === "Pending",
    deduplicated: false,
  };
}

/**
 * Submits the owning Client's latest saved `PrdVersion` for CAP-07 screening and publication.
 * Strictly enforces client gate, explicit acknowledgment, milestone plan, CAP-01 gate, CAP-02
 * completion, and deterministic checks before queueing CAP-07. Never publishes on AI outage.
 */
export async function submitPrdForPublication(
  accountId: string,
  projectId: string,
  rawInput: SubmitPublicationInput | unknown,
  deps: { now?: () => Date } = {},
): Promise<SubmitPublicationResult> {
  const parsed = submitPublicationSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new PublicationServiceError(
      "INVALID_INPUT",
      400,
      "Provide prdVersionId and explicit acknowledgment (acknowledged: true).",
    );
  }

  // Ownership check first so non-owners always see PROJECT_NOT_FOUND (404).
  const project = await db.project.findFirst({
    where: { id: projectId, ownerId: accountId },
    select: {
      id: true,
      ownerId: true,
      versions: {
        orderBy: { number: "asc" },
        select: { id: true, number: true, status: true, content: true },
      },
    },
  });
  if (!project) {
    throw new PublicationServiceError("PROJECT_NOT_FOUND", 404, "Project not found.");
  }

  const version = project.versions.find((v) => v.id === parsed.data.prdVersionId);
  if (!version) {
    throw new PublicationServiceError("VERSION_NOT_FOUND", 404, "PRD version not found.");
  }

  const latestVersion = project.versions[project.versions.length - 1]!;
  if (version.id !== latestVersion.id) {
    throw new PublicationServiceError(
      "NOT_LATEST_VERSION",
      409,
      `Only the latest saved PRD version (v${latestVersion.number}) can be submitted for publication.`,
    );
  }

  if (version.status === "Published") {
    throw new PublicationServiceError(
      "ALREADY_PUBLISHED",
      409,
      `PRD v${version.number} is already published.`,
    );
  }
  if (version.status === "Held") {
    throw new PublicationServiceError(
      "VERSION_HELD",
      409,
      `PRD v${version.number} is held and immutable. Fork v${version.number + 1} or wait for Admin review.`,
    );
  }
  if (version.status === "PendingRetry") {
    throw new PublicationServiceError(
      "VERSION_PENDING_RETRY",
      409,
      `PRD v${version.number} is awaiting screening retry. Use Retry Screening.`,
    );
  }

  const content = coerceStoredPrdContent(version.content);
  const [clientGate, clarity, budgetRealism] = await Promise.all([
    checkClientGate(accountId),
    getPrdReadiness(projectId, { accountId, prdVersionId: version.id }),
    getBudgetRealism(projectId, { accountId, prdVersionId: version.id }),
  ]);

  const prereq = validatePublicationPrerequisites({
    clientGate,
    acknowledged: parsed.data.acknowledged,
    milestoneCheck: checkMilestonePlan(content),
    clarity,
    budgetRealism,
  });

  if (!prereq.ok) {
    if (
      prereq.failures.length === 1 &&
      prereq.failures[0]!.code === "CLIENT_GATE_LOCKED" &&
      !clientGate.allowed
    ) {
      throw new PublicationServiceError("PRD_GATE_LOCKED", 403, clientGate.message, {
        gateCode: clientGate.code,
        failures: prereq.failures,
      });
    }
    throw new PublicationServiceError(
      "PUBLICATION_PREREQUISITES_UNMET",
      400,
      prereq.failures[0]!.message,
      { failures: prereq.failures },
    );
  }

  // Re-use any already in-flight CAP-07 screening for this exact version.
  const pendingExisting = await db.prdScreening.findFirst({
    where: { projectId, prdVersionId: version.id, outcome: "Pending" },
    orderBy: [{ createdAt: "desc" }],
  });
  if (pendingExisting?.aiJobId) {
    const reconciled =
      (await finalizeScreeningForAiJob(pendingExisting.aiJobId, {
        now: deps.now,
        onPublished: triggerPrdEmbeddingRefresh,
      })) ?? pendingExisting;
    if (reconciled.outcome === "Pending") {
      const publication = await getProjectPublicationState(projectId, { accountId });
      return {
        publication,
        screening: toScreeningDto(reconciled),
        aiJobId: reconciled.aiJobId,
        queued: false,
        deduplicated: true,
      };
    }
  }

  const duplicate = await findDuplicateActivePosting(accountId, version.id, content);
  const deterministicFlags = runDeterministicPrdChecks(content, {
    duplicateActivePosting: duplicate !== null,
    duplicateProjectId: duplicate?.duplicateProjectId,
    duplicateVersionNumber: duplicate?.duplicateVersionNumber,
  });

  return enqueueScreeningAttempt({
    accountId,
    projectId,
    prdVersion: version,
    content,
    deterministicFlags,
    now: deps.now ?? (() => new Date()),
  });
}

/**
 * Retries CAP-07 screening for a version strictly in `PendingRetry` status.
 */
export async function retryPrdScreening(
  accountId: string,
  projectId: string,
  prdVersionId: string,
  deps: { now?: () => Date } = {},
): Promise<SubmitPublicationResult> {
  const project = await db.project.findFirst({
    where: { id: projectId, ownerId: accountId },
    select: {
      id: true,
      versions: {
        orderBy: { number: "asc" },
        select: { id: true, number: true, status: true, content: true },
      },
    },
  });
  if (!project) {
    throw new PublicationServiceError("PROJECT_NOT_FOUND", 404, "Project not found.");
  }

  const version = project.versions.find((v) => v.id === prdVersionId);
  if (!version) {
    throw new PublicationServiceError("VERSION_NOT_FOUND", 404, "PRD version not found.");
  }

  if (version.status !== "PendingRetry") {
    throw new PublicationServiceError(
      "RETRY_NOT_ALLOWED",
      409,
      `Retry screening is only allowed when a version is in PendingRetry status (current status: ${version.status}).`,
    );
  }

  const currentPublished = project.versions.find((v) => v.status === "Published") ?? null;
  if (
    !canVersionSupersedePublished({
      candidateVersion: version.number,
      currentPublishedVersion: currentPublished?.number ?? null,
    })
  ) {
    throw new PublicationServiceError(
      "STALE_HELD_VERSION",
      409,
      `Cannot retry publication of v${version.number} because newer v${currentPublished?.number} is already published.`,
    );
  }

  const content = coerceStoredPrdContent(version.content);
  const [clientGate, clarity, budgetRealism] = await Promise.all([
    checkClientGate(accountId),
    getPrdReadiness(projectId, { accountId, prdVersionId: version.id }),
    getBudgetRealism(projectId, { accountId, prdVersionId: version.id }),
  ]);

  const prereq = validatePublicationPrerequisites({
    clientGate,
    acknowledged: true,
    milestoneCheck: checkMilestonePlan(content),
    clarity,
    budgetRealism,
  });

  if (!prereq.ok) {
    if (
      prereq.failures.length === 1 &&
      prereq.failures[0]!.code === "CLIENT_GATE_LOCKED" &&
      !clientGate.allowed
    ) {
      throw new PublicationServiceError("PRD_GATE_LOCKED", 403, clientGate.message, {
        gateCode: clientGate.code,
        failures: prereq.failures,
      });
    }
    throw new PublicationServiceError(
      "PUBLICATION_PREREQUISITES_UNMET",
      400,
      prereq.failures[0]!.message,
      { failures: prereq.failures },
    );
  }

  const duplicate = await findDuplicateActivePosting(accountId, version.id, content);
  const deterministicFlags = runDeterministicPrdChecks(content, {
    duplicateActivePosting: duplicate !== null,
    duplicateProjectId: duplicate?.duplicateProjectId,
    duplicateVersionNumber: duplicate?.duplicateVersionNumber,
  });

  return enqueueScreeningAttempt({
    accountId,
    projectId,
    prdVersion: version,
    content,
    deterministicFlags,
    now: deps.now ?? (() => new Date()),
  });
}

/**
 * Forks an editable draft (`v(n+1)`) from an immutable `Held` `PrdVersion` without ever mutating
 * the held snapshot. The Client can then edit, re-run CAP-01/CAP-02, save `v(n+1)`, and publish.
 */
export async function forkDraftFromHeldVersion(
  accountId: string,
  projectId: string,
  prdVersionId: string,
  opts: { patch?: Partial<PrdContent> } = {},
): Promise<ForkFromHeldResult> {
  const project = await db.project.findFirst({
    where: { id: projectId, ownerId: accountId },
    select: {
      id: true,
      title: true,
      draftRevision: true,
      versions: {
        orderBy: { number: "asc" },
        select: { id: true, number: true, status: true, content: true },
      },
    },
  });
  if (!project) {
    throw new PublicationServiceError("PROJECT_NOT_FOUND", 404, "Project not found.");
  }

  const gate = await checkClientGate(accountId);
  if (!gate.allowed) {
    throw new PublicationServiceError("PRD_GATE_LOCKED", 403, gate.message, {
      gateCode: gate.code,
    });
  }

  const heldVersion = project.versions.find((v) => v.id === prdVersionId);
  if (!heldVersion) {
    throw new PublicationServiceError("VERSION_NOT_FOUND", 404, "PRD version not found.");
  }
  if (heldVersion.status !== "Held") {
    throw new PublicationServiceError(
      "VERSION_NOT_HELD",
      409,
      `Version v${heldVersion.number} is not held (current status: ${heldVersion.status}).`,
    );
  }

  const baseContent = coerceStoredPrdContent(heldVersion.content);
  let nextDraft: PrdContent;
  try {
    nextDraft = opts.patch ? parsePrdContent({ ...baseContent, ...opts.patch }) : baseContent;
  } catch (error) {
    if (error instanceof ScopingRuleError) {
      throw new PublicationServiceError("INVALID_PRD_CONTENT", 400, error.message);
    }
    throw error;
  }

  const latestNumber = project.versions[project.versions.length - 1]?.number ?? heldVersion.number;

  await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`prd:${projectId}`}))`;
    await tx.project.update({
      where: { id: projectId },
      data: {
        draft: nextDraft as unknown as Prisma.InputJsonValue,
        title: nextDraft.title || project.title,
        draftRevision: { increment: 1 },
      },
    });
    await recordAuditEvent(
      {
        actorId: accountId,
        action: AUDIT_ACTIONS.PRD_FORKED_FROM_HELD,
        targetType: "PrdVersion",
        targetId: heldVersion.id,
        outcome: "Success",
        detail: {
          projectId,
          heldVersionNumber: heldVersion.number,
          nextVersionNumber: latestNumber + 1,
        },
      },
      tx,
    );
  });

  const studio = await getProjectStudio(accountId, projectId);
  return {
    studio,
    forkedFromVersionNumber: heldVersion.number,
    nextVersionNumber: latestNumber + 1,
  };
}

/**
 * Lists all held PRD postings awaiting Admin review (oldest first).
 * Isolated active Admin accounts only.
 */
export async function listHeldPrdScreenings(
  adminId: string,
): Promise<AdminQueueHeldScreeningItem[]> {
  await assertActiveIsolatedAdmin(adminId);

  const heldRows = await db.prdScreening.findMany({
    where: { outcome: "Held" },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  if (heldRows.length === 0) return [];

  const projectIds = [...new Set(heldRows.map((row) => row.projectId))];
  const versionIds = [...new Set(heldRows.map((row) => row.prdVersionId))];

  const [projects, versions, publishedVersions] = await Promise.all([
    db.project.findMany({
      where: { id: { in: projectIds } },
      select: {
        id: true,
        title: true,
        owner: {
          select: {
            id: true,
            displayName: true,
            email: true,
            activeRole: true,
            identityStatus: true,
          },
        },
      },
    }),
    db.prdVersion.findMany({
      where: { id: { in: versionIds } },
      select: { id: true, projectId: true, number: true, status: true, content: true },
    }),
    db.prdVersion.findMany({
      where: { projectId: { in: projectIds }, status: "Published" },
      select: { projectId: true, number: true },
    }),
  ]);

  const projectById = new Map(projects.map((p) => [p.id, p]));
  const versionById = new Map(versions.map((v) => [v.id, v]));
  const publishedNumberByProject = new Map(
    publishedVersions.map((v) => [v.projectId, v.number]),
  );

  const items: AdminQueueHeldScreeningItem[] = [];
  for (const row of heldRows) {
    const project = projectById.get(row.projectId);
    const version = versionById.get(row.prdVersionId);
    if (!project || !version || version.status !== "Held") continue;

    const currentPublishedVersionNumber =
      publishedNumberByProject.get(row.projectId) ?? null;
    const supersededByPublished = !canVersionSupersedePublished({
      candidateVersion: version.number,
      currentPublishedVersion: currentPublishedVersionNumber,
    });

    items.push({
      ...toScreeningDto(row),
      projectTitle: project.title,
      prdVersionStatus: version.status,
      prdContent: coerceStoredPrdContent(version.content),
      currentPublishedVersionNumber,
      supersededByPublished,
      client: {
        id: project.owner.id,
        displayName: project.owner.displayName,
        email: project.owner.email,
        activeRole: project.owner.activeRole,
        identityStatus: project.owner.identityStatus,
      },
    });
  }

  return items;
}

/**
 * Records an Admin decision (`Clear` or `KeepHeld`) on a held PRD screening with mandatory reason.
 *
 * - `Clear`: acquires per-project advisory lock and enforces `canVersionSupersedePublished`.
 *   Refuses with `409 STALE_HELD_VERSION` if a newer version is already `Published` (R12).
 *   Otherwise promotes the held version to `Published` (demoting any older published version to
 *   `Saved`), triggers `requestPrdEmbeddingRefresh()`, audits, notifies in-app, and sends email.
 * - `KeepHeld`: records `AdminKeptHeld` while leaving the held `PrdVersion` immutable, audits,
 *   notifies in-app, and sends branded Civic Prospectus email.
 */
export async function decideHeldPrdScreening(
  input: DecideHeldScreeningInput,
  deps: DecideHeldScreeningDeps = {},
): Promise<DecideHeldScreeningResult> {
  await assertActiveIsolatedAdmin(input.adminId);

  if (input.decision !== "Clear" && input.decision !== "KeepHeld") {
    throw new PublicationServiceError(
      "INVALID_DECISION",
      400,
      "Screening decision must be Clear or KeepHeld.",
    );
  }

  let reason: string;
  try {
    reason = validateDecisionReason(input.reason);
  } catch (error) {
    if (error instanceof VerificationRuleError) {
      throw new PublicationServiceError("INVALID_DECISION_REASON", 400, error.message);
    }
    throw error;
  }

  const lookup = await db.prdScreening.findUnique({
    where: { id: input.screeningId },
    select: { id: true, projectId: true },
  });
  if (!lookup) {
    throw new PublicationServiceError(
      "SCREENING_NOT_FOUND",
      404,
      "Held PRD screening record not found.",
    );
  }

  const now = (deps.now ?? (() => new Date()))();

  const txResult = await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`prd:${lookup.projectId}`}))`;

    const screening = await tx.prdScreening.findUnique({
      where: { id: input.screeningId },
    });
    if (!screening) {
      throw new PublicationServiceError(
        "SCREENING_NOT_FOUND",
        404,
        "Held PRD screening record not found.",
      );
    }
    if (screening.outcome !== "Held") {
      throw new PublicationServiceError(
        "SCREENING_ALREADY_DECIDED",
        409,
        `This screening record has already been decided (${screening.outcome}).`,
      );
    }

    const [prdVersion, project] = await Promise.all([
      tx.prdVersion.findUnique({
        where: { id: screening.prdVersionId },
      }),
      tx.project.findUnique({
        where: { id: screening.projectId },
        select: {
          id: true,
          title: true,
          ownerId: true,
          owner: { select: { id: true, email: true, displayName: true } },
        },
      }),
    ]);

    if (!prdVersion || !project) {
      throw new PublicationServiceError(
        "VERSION_NOT_FOUND",
        404,
        "PRD version associated with this screening record was not found.",
      );
    }

    let finalVersionStatus: PrdVersionStatus = prdVersion.status;
    let published = false;
    let supersededVersionNumber: number | null = null;
    let embeddingPayload: PublishedPrdEmbeddingPayload | null = null;

    if (input.decision === "Clear") {
      const currentPublished = await tx.prdVersion.findFirst({
        where: { projectId: project.id, status: "Published" },
        select: { id: true, number: true },
      });

      if (
        !canVersionSupersedePublished({
          candidateVersion: prdVersion.number,
          currentPublishedVersion: currentPublished?.number ?? null,
        })
      ) {
        throw new PublicationServiceError(
          "STALE_HELD_VERSION",
          409,
          `Cannot clear and publish v${prdVersion.number} because newer version v${currentPublished?.number} is already published.`,
        );
      }

      if (currentPublished) {
        supersededVersionNumber = currentPublished.number;
        await tx.prdVersion.update({
          where: { id: currentPublished.id },
          data: { status: "Saved" },
        });
      }

      await tx.prdVersion.update({
        where: { id: prdVersion.id },
        data: { status: "Published" },
      });
      await tx.project.update({
        where: { id: project.id },
        data: { updatedAt: now },
      });

      finalVersionStatus = "Published";
      published = true;

      const content = coerceStoredPrdContent(prdVersion.content);
      embeddingPayload = {
        projectId: project.id,
        prdVersionId: prdVersion.id,
        prdVersionNumber: prdVersion.number,
        ownerAccountId: project.ownerId,
        text: buildPrdEmbeddingText(content),
        skills: content.requiredSkills,
      };
    }

    const updatedScreening = await tx.prdScreening.update({
      where: { id: screening.id },
      data: {
        outcome: input.decision === "Clear" ? "AdminCleared" : "AdminKeptHeld",
        reviewerId: input.adminId,
        reviewReason: reason,
        reviewedAt: now,
        ...(published ? { publishedAt: now } : {}),
      },
    });

    const decisionAudit = await recordAuditEvent(
      {
        actorId: input.adminId,
        action: AUDIT_ACTIONS.PRD_SCREENING_DECIDED,
        targetType: "PrdScreening",
        targetId: screening.id,
        outcome: "Success",
        reason,
        detail: {
          projectId: project.id,
          prdVersionId: prdVersion.id,
          prdVersionNumber: prdVersion.number,
          decision: input.decision,
          published,
          supersededVersionNumber,
        },
      },
      tx,
    );

    if (published) {
      await recordAuditEvent(
        {
          actorId: input.adminId,
          action: AUDIT_ACTIONS.PRD_PUBLISHED,
          targetType: "PrdVersion",
          targetId: prdVersion.id,
          outcome: "Success",
          reason,
          detail: {
            projectId: project.id,
            prdVersionNumber: prdVersion.number,
            screeningId: screening.id,
            supersededVersionNumber,
            viaAdminReview: true,
          },
        },
        tx,
      );
    }

    const notification = await createNotification(
      {
        accountId: project.owner.id,
        title:
          input.decision === "Clear"
            ? `PRD v${prdVersion.number} cleared and published`
            : `PRD v${prdVersion.number} kept held after review`,
        body:
          input.decision === "Clear"
            ? `An administrator cleared v${prdVersion.number} of "${project.title}" for publication. Reason: ${reason}`
            : `An administrator kept v${prdVersion.number} of "${project.title}" held. Fork v${prdVersion.number + 1} in ScopeScribe Studio to address the flagged items. Reason: ${reason}`,
        link: `/projects/${project.id}/prd`,
      },
      tx,
    );

    return {
      updatedScreening,
      finalVersionStatus,
      published,
      auditEventId: decisionAudit.id,
      notificationId: notification.id,
      projectTitle: project.title,
      projectId: project.id,
      prdVersionNumber: prdVersion.number,
      owner: project.owner,
      embeddingPayload,
    };
  });

  if (txResult.embeddingPayload) {
    await requestPrdEmbeddingRefresh(txResult.embeddingPayload);
    // Ticket #18 (Q16): an Admin-cleared publication queues AG-02 matching automatically.
    await queueMatchRunForPublication(txResult.embeddingPayload);
  }

  const appUrl = (deps.appUrl ?? getEnv().APP_URL).replace(/\/+$/, "");
  const emailResult = await sendScreeningDecisionEmail(
    {
      to: txResult.owner.email,
      displayName: txResult.owner.displayName,
      screeningId: txResult.updatedScreening.id,
      projectTitle: txResult.projectTitle,
      prdVersionNumber: txResult.prdVersionNumber,
      decision: input.decision,
      reason,
      actionUrl: `${appUrl}/projects/${txResult.projectId}/prd`,
    },
    deps.emailTransport ?? getEmailTransport(),
  );

  return {
    screening: toScreeningDto(txResult.updatedScreening),
    prdVersionStatus: txResult.finalVersionStatus,
    published: txResult.published,
    auditEventId: txResult.auditEventId,
    notificationId: txResult.notificationId,
    emailMessageId: emailResult.messageId,
  };
}
