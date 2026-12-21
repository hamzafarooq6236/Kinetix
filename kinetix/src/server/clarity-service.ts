import "server-only";
import type { Prisma, PrdClarityAssessment } from "@/generated/prisma/client";
import { AiServiceError, submitAiJob } from "@/server/ai-service";
import {
  computePrdContentHash,
  finalizeClarityAssessmentForJob,
} from "@/server/infra/clarity-store";
import { db } from "@/server/infra/db";
import {
  READINESS_CORE_COUNT,
  READINESS_GATE_MIN_CLEAR,
  type ReadinessFailingCoreItem,
  type ReadinessItemResult,
  type ScopeCreepFlag,
  evaluateReadinessGate,
  pendingReadinessItems,
} from "@/server/rules/readiness";
import {
  type PrdContent,
  coerceStoredPrdContent,
  prdContentEquals,
} from "@/server/rules/scoping";
import {
  ScopingServiceError,
  getOwnedPrdDraft,
} from "@/server/scoping-service";

/**
 * CAP-01 scope clarity & readiness service (Module 2, Ticket #14).
 *
 * Seams:
 * - Studio UI & `/api/projects/[id]/clarity` -> `getPrdReadiness()` & `requestPrdClarityCheck()`.
 * - Publication gate (#16) -> `getPrdReadiness(projectId, { prdVersionId })`:
 *   returns `{ status, gatePassed, clearCount, coreClearCount, clarityScore, items, stale, assessmentId, configVersion }`.
 *   Publication MUST stay blocked whenever `!gatePassed || stale || status !== "Completed"`.
 */

export type PrdReadinessStatus = "Unchecked" | "Pending" | "Completed" | "Failed";

export interface PrdReadinessDto {
  projectId: string;
  status: PrdReadinessStatus;
  gatePassed: boolean;
  clearCount: number;
  requiredClear: number;
  coreClearCount: number;
  coreTotal: number;
  failingCoreItems: ReadinessFailingCoreItem[];
  clarityScore: number | null;
  creepRiskScore: number | null;
  items: ReadinessItemResult[];
  creepFlags: ScopeCreepFlag[];
  stale: boolean;
  assessmentId: string | null;
  aiJobId: string | null;
  configVersion: number | null;
  configVersionId: string | null;
  model: string | null;
  confidence: number | null;
  needsHumanReview: boolean;
  assessedRevision: number | null;
  currentRevision: number;
  errorCode: string | null;
  errorMessage: string | null;
  gateMessage: string;
  assessedAt: string | null;
}

export interface GetPrdReadinessOptions {
  /** When set, enforces project ownership (returns PROJECT_NOT_FOUND for non-owners). */
  accountId?: string;
  /** When set (Ticket #16), evaluates readiness against that specific immutable PrdVersion. */
  prdVersionId?: string;
  tx?: Prisma.TransactionClient;
}

export interface RequestPrdClarityCheckOptions {
  prdVersionId?: string;
}

export interface RequestPrdClarityCheckResult {
  readiness: PrdReadinessDto;
  jobId: string | null;
  queued: boolean;
  deduplicated: boolean;
}

function coerceStoredItems(raw: Prisma.JsonValue, fallback: PrdContent): ReadinessItemResult[] {
  if (Array.isArray(raw) && raw.length === 20) {
    return raw as unknown as ReadinessItemResult[];
  }
  return pendingReadinessItems(fallback);
}

function coerceStoredCreepFlags(raw: Prisma.JsonValue): ScopeCreepFlag[] {
  if (Array.isArray(raw)) {
    return raw as unknown as ScopeCreepFlag[];
  }
  return [];
}

function toReadinessDto(params: {
  projectId: string;
  currentRevision: number;
  targetContent: PrdContent;
  targetHash: string;
  checkRevisionMatch: boolean;
  assessment: PrdClarityAssessment | null;
}): PrdReadinessDto {
  const { projectId, currentRevision, targetContent, targetHash, checkRevisionMatch, assessment } =
    params;

  if (!assessment) {
    const items = pendingReadinessItems(targetContent);
    const gate = evaluateReadinessGate(items);
    return {
      projectId,
      status: "Unchecked",
      gatePassed: false,
      clearCount: 0,
      requiredClear: READINESS_GATE_MIN_CLEAR,
      coreClearCount: 0,
      coreTotal: READINESS_CORE_COUNT,
      failingCoreItems: gate.failingCoreItems,
      clarityScore: null,
      creepRiskScore: null,
      items,
      creepFlags: [],
      stale: false,
      assessmentId: null,
      aiJobId: null,
      configVersion: null,
      configVersionId: null,
      model: null,
      confidence: null,
      needsHumanReview: false,
      assessedRevision: null,
      currentRevision,
      errorCode: null,
      errorMessage: null,
      gateMessage: "CAP-01 clarity check has not run yet; publication stays blocked.",
      assessedAt: null,
    };
  }

  const stale =
    assessment.contentHash !== targetHash ||
    (checkRevisionMatch && assessment.draftRevision !== currentRevision);

  if (assessment.status === "Pending") {
    const items = pendingReadinessItems(targetContent);
    const gate = evaluateReadinessGate(items);
    return {
      projectId,
      status: "Pending",
      gatePassed: false,
      clearCount: 0,
      requiredClear: READINESS_GATE_MIN_CLEAR,
      coreClearCount: 0,
      coreTotal: READINESS_CORE_COUNT,
      failingCoreItems: gate.failingCoreItems,
      clarityScore: null,
      creepRiskScore: null,
      items,
      creepFlags: [],
      stale,
      assessmentId: assessment.id,
      aiJobId: assessment.aiJobId,
      configVersion: assessment.configVersion,
      configVersionId: assessment.configVersionId,
      model: assessment.model,
      confidence: null,
      needsHumanReview: false,
      assessedRevision: assessment.draftRevision,
      currentRevision,
      errorCode: null,
      errorMessage: null,
      gateMessage: "CAP-01 clarity check is running; publication stays blocked.",
      assessedAt: assessment.updatedAt.toISOString(),
    };
  }

  if (assessment.status === "Failed") {
    const items = pendingReadinessItems(targetContent);
    const gate = evaluateReadinessGate(items);
    return {
      projectId,
      status: "Failed",
      gatePassed: false,
      clearCount: 0,
      requiredClear: READINESS_GATE_MIN_CLEAR,
      coreClearCount: 0,
      coreTotal: READINESS_CORE_COUNT,
      failingCoreItems: gate.failingCoreItems,
      clarityScore: null,
      creepRiskScore: null,
      items,
      creepFlags: [],
      stale,
      assessmentId: assessment.id,
      aiJobId: assessment.aiJobId,
      configVersion: assessment.configVersion,
      configVersionId: assessment.configVersionId,
      model: assessment.model,
      confidence: null,
      needsHumanReview: false,
      assessedRevision: assessment.draftRevision,
      currentRevision,
      errorCode: assessment.errorCode,
      errorMessage: assessment.errorMessage,
      gateMessage: "CAP-01 clarity check is pending retry; publication stays blocked.",
      assessedAt: assessment.updatedAt.toISOString(),
    };
  }

  const items = coerceStoredItems(assessment.items, targetContent);
  const creepFlags = coerceStoredCreepFlags(assessment.creepFlags);
  const gate = evaluateReadinessGate(items);
  const gatePassed = !stale && assessment.gatePassed && gate.gatePassed;

  return {
    projectId,
    status: "Completed",
    gatePassed,
    clearCount: gate.clearCount,
    requiredClear: READINESS_GATE_MIN_CLEAR,
    coreClearCount: gate.coreClearCount,
    coreTotal: gate.coreTotal,
    failingCoreItems: gate.failingCoreItems,
    clarityScore: assessment.clarityScore,
    creepRiskScore: assessment.creepRiskScore,
    items,
    creepFlags,
    stale,
    assessmentId: assessment.id,
    aiJobId: assessment.aiJobId,
    configVersion: assessment.configVersion,
    configVersionId: assessment.configVersionId,
    model: assessment.model,
    confidence: assessment.confidence,
    needsHumanReview: assessment.needsHumanReview,
    assessedRevision: assessment.draftRevision,
    currentRevision,
    errorCode: null,
    errorMessage: null,
    gateMessage: stale
      ? "The draft changed after the last CAP-01 check. Re-run clarity check before publishing."
      : gate.message,
    assessedAt: assessment.updatedAt.toISOString(),
  };
}

/**
 * Loads the current CAP-01 readiness state for a project (or for a specific frozen `PrdVersion`
 * when `opts.prdVersionId` is supplied by Ticket #16). Automatically reconciles a `Pending` row
 * whose `AiJob` has already reached a terminal state, and marks `stale: true` + `gatePassed: false`
 * whenever `draftRevision` or adopted content moved past the assessed snapshot.
 */
export async function getPrdReadiness(
  projectId: string,
  opts: GetPrdReadinessOptions = {},
): Promise<PrdReadinessDto> {
  if (typeof projectId !== "string" || projectId.length === 0 || projectId.length > 64) {
    throw new ScopingServiceError("PROJECT_NOT_FOUND", 404, "Project not found.");
  }

  const client = opts.tx ?? db;
  const project = await client.project.findFirst({
    where: opts.accountId ? { id: projectId, ownerId: opts.accountId } : { id: projectId },
    select: { id: true, draft: true, draftRevision: true },
  });
  if (!project) {
    throw new ScopingServiceError("PROJECT_NOT_FOUND", 404, "Project not found.");
  }

  let targetContent = coerceStoredPrdContent(project.draft);
  let targetHash = computePrdContentHash(targetContent);
  let checkRevisionMatch = true;
  let assessment: PrdClarityAssessment | null = null;

  if (opts.prdVersionId) {
    const version = await client.prdVersion.findFirst({
      where: { id: opts.prdVersionId, projectId },
      select: { id: true, content: true },
    });
    if (!version) {
      throw new ScopingServiceError("VERSION_NOT_FOUND", 404, "PRD version not found.");
    }
    targetContent = coerceStoredPrdContent(version.content);
    targetHash = computePrdContentHash(targetContent);
    checkRevisionMatch = false;

    assessment = await client.prdClarityAssessment.findFirst({
      where: {
        projectId,
        OR: [{ prdVersionId: version.id }, { contentHash: targetHash }],
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
  } else {
    assessment = await client.prdClarityAssessment.findFirst({
      where: { projectId },
      orderBy: [{ draftRevision: "desc" }, { createdAt: "desc" }, { id: "desc" }],
    });
  }

  if (assessment?.status === "Pending" && assessment.aiJobId) {
    const reconciled = await finalizeClarityAssessmentForJob(assessment.aiJobId, client);
    if (reconciled) assessment = reconciled;
  }

  return toReadinessDto({
    projectId: project.id,
    currentRevision: project.draftRevision,
    targetContent,
    targetHash,
    checkRevisionMatch,
    assessment,
  });
}

/**
 * Queues (or retries) a CAP-01 scope clarity job for the owning Client's adopted PRD draft.
 * Tracks `PrdClarityAssessment` (`Pending`), verifies every quote against the exact adopted
 * snapshot on completion, and records honest `Failed` state without fabricating scores on outage.
 */
export async function requestPrdClarityCheck(
  accountId: string,
  projectId: string,
  opts: RequestPrdClarityCheckOptions = {},
): Promise<RequestPrdClarityCheckResult> {
  const owned = await getOwnedPrdDraft(accountId, projectId);

  let targetContent = owned.draft;
  let targetVersionId: string | null =
    owned.latestVersion && prdContentEquals(owned.draft, owned.latestVersion.content)
      ? owned.latestVersion.id
      : null;

  if (opts.prdVersionId) {
    const version = await db.prdVersion.findFirst({
      where: { id: opts.prdVersionId, projectId },
      select: { id: true, content: true },
    });
    if (!version) {
      throw new ScopingServiceError("VERSION_NOT_FOUND", 404, "PRD version not found.");
    }
    targetContent = coerceStoredPrdContent(version.content);
    targetVersionId = version.id;
  }

  try {
    const submission = await submitAiJob({
      accountId,
      functionId: "CAP-01",
      input: {
        projectId,
        draftRevision: owned.draftRevision,
        prdVersionId: targetVersionId,
        content: targetContent,
      },
    });

    await finalizeClarityAssessmentForJob(submission.jobId);

    const readiness = await getPrdReadiness(projectId, {
      accountId,
      prdVersionId: opts.prdVersionId,
    });
    return {
      readiness,
      jobId: submission.jobId,
      queued: submission.status === "Queued" && !submission.deduplicated,
      deduplicated: submission.deduplicated,
    };
  } catch (error) {
    if (error instanceof AiServiceError && error.code === "AI_QUEUE_UNAVAILABLE") {
      await db.prdClarityAssessment.create({
        data: {
          projectId,
          draftRevision: owned.draftRevision,
          contentHash: computePrdContentHash(targetContent),
          prdVersionId: targetVersionId,
          aiJobId: null,
          status: "Failed",
          clarityScore: null,
          clearCount: 0,
          coreClearCount: 0,
          gatePassed: false,
          creepRiskScore: null,
          errorCode: error.code,
          errorMessage: error.message,
          items: pendingReadinessItems(targetContent) as unknown as Prisma.InputJsonValue,
          creepFlags: [] as unknown as Prisma.InputJsonValue,
        },
      });
      const readiness = await getPrdReadiness(projectId, {
        accountId,
        prdVersionId: opts.prdVersionId,
      });
      return { readiness, jobId: null, queued: false, deduplicated: false };
    }
    throw error;
  }
}
