import "server-only";
import type { PrdBudgetAssessment, Prisma } from "@/generated/prisma/client";
import { AiServiceError, submitAiJob } from "@/server/ai-service";
import {
  dateToIsoDay,
  finalizeBudgetAssessmentFromAiJob,
  listMarketRatesByCategory,
  seedMarketRates as seedMarketRatesRepo,
  toSafePaisa,
} from "@/server/infra/budget-realism-repository";
import { db } from "@/server/infra/db";
import {
  OnboardingServiceError,
  verifyCanCreateOrPublishPrd,
} from "@/server/onboarding-service";
import {
  BUDGET_REALISM_ADVISORY_LABEL,
  BUDGET_REALISM_RATING_LABELS,
  type BudgetRealismComparable,
  type BudgetRealismRatingCode,
  buildCap02Input,
  cap02InputSchema,
  checkBudgetRealismPrerequisites,
  isCap02InputCurrent,
} from "@/server/rules/budget-realism";
import type { MarketRateRecord } from "@/server/rules/market-rates";
import { type PrdContent, coerceStoredPrdContent } from "@/server/rules/scoping";
import { ScopingServiceError, getOwnedPrdDraft } from "@/server/scoping-service";

/**
 * CAP-02 budget realism application service (Module 2, Ticket #15, FR-078).
 *
 * Orchestrates PKR market-rate lookup, CAP-02 AI job submission via `submitAiJob`, code-verified
 * FR-078 band persistence (`PrdBudgetAssessment`), honest outage/retry handling (Q32), and the
 * `getBudgetRealism(projectId, opts?)` read seam consumed by Studio UI and Ticket #16.
 */

export type BudgetRealismServiceErrorCode =
  | "CATEGORY_MISSING"
  | "BUDGET_MISSING"
  | "PRD_GATE_LOCKED"
  | "ACCOUNT_NOT_FOUND";

export class BudgetRealismServiceError extends Error {
  readonly code: BudgetRealismServiceErrorCode;
  readonly status: number;
  readonly gateCode?: string;

  constructor(
    code: BudgetRealismServiceErrorCode,
    status: number,
    message: string,
    opts?: { gateCode?: string },
  ) {
    super(message);
    this.name = "BudgetRealismServiceError";
    this.code = code;
    this.status = status;
    this.gateCode = opts?.gateCode;
  }
}

export type BudgetRealismViewStatus = "NotChecked" | "Pending" | "Completed" | "Failed";

export interface BudgetRealismDto {
  status: BudgetRealismViewStatus;
  rating: BudgetRealismRatingCode | null;
  label: string;
  advisoryLabel: string;
  budgetPaisa: number | null;
  category: string;
  medianPaisa: number | null;
  ratio: number | null;
  ratioBasisPoints: number | null;
  sampleCount: number;
  capturedOn: string | null;
  capturedRangeStart: string | null;
  capturedRangeEnd: string | null;
  comparables: BudgetRealismComparable[];
  advice: string | null;
  confidence: number | null;
  needsHumanReview: boolean;
  stale: boolean;
  assessmentId: string | null;
  aiJobId: string | null;
  configVersion: number | null;
  draftRevision: number | null;
  errorCode: string | null;
  errorMessage: string | null;
  canCheck: boolean;
  cannotCheckReason: string | null;
  updatedAt: string | null;
}

export interface GetBudgetRealismOptions {
  /** When supplied, enforces project ownership (required for user-facing routes). */
  accountId?: string;
  /** Optional saved PRD version ID to evaluate freshness against (Ticket #16). */
  prdVersionId?: string;
}

export interface RequestBudgetRealismOptions {
  prdVersionId?: string;
}

export interface RequestBudgetRealismResult {
  status: "Pending" | "Completed" | "Failed";
  aiJobId: string | null;
  deduplicated: boolean;
  assessment: BudgetRealismDto;
}

/** Idempotently seeds PKR category market-rate reference records. */
export async function seedMarketRates(
  records?: readonly MarketRateRecord[],
): Promise<{ count: number }> {
  return seedMarketRatesRepo(records);
}

function coerceStoredComparables(raw: Prisma.JsonValue): BudgetRealismComparable[] {
  if (!Array.isArray(raw)) return [];
  const out: BudgetRealismComparable[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    if (
      typeof rec.id === "string" &&
      typeof rec.title === "string" &&
      typeof rec.scopeSummary === "string" &&
      typeof rec.amountPaisa === "number" &&
      typeof rec.capturedOn === "string" &&
      typeof rec.source === "string" &&
      typeof rec.reason === "string"
    ) {
      out.push({
        id: rec.id,
        title: rec.title,
        scopeSummary: rec.scopeSummary,
        amountPaisa: rec.amountPaisa,
        durationWeeks: typeof rec.durationWeeks === "number" ? rec.durationWeeks : null,
        capturedOn: rec.capturedOn,
        source: rec.source,
        reason: rec.reason,
      });
    }
  }
  return out;
}

function labelForAssessment(row: PrdBudgetAssessment): string {
  if (row.status === "Pending") return "Checking budget…";
  if (row.status === "Failed") return "Check pending";
  if (row.rating) return BUDGET_REALISM_RATING_LABELS[row.rating];
  return "Check pending";
}

function toDto(
  row: PrdBudgetAssessment | null,
  target: {
    content: PrdContent;
    canCheck: boolean;
    cannotCheckReason: string | null;
    stale: boolean;
  },
): BudgetRealismDto {
  if (!row) {
    return {
      status: "NotChecked",
      rating: null,
      label: "Not checked",
      advisoryLabel: BUDGET_REALISM_ADVISORY_LABEL,
      budgetPaisa: target.content.budgetPaisa,
      category: target.content.category,
      medianPaisa: null,
      ratio: null,
      ratioBasisPoints: null,
      sampleCount: 0,
      capturedOn: null,
      capturedRangeStart: null,
      capturedRangeEnd: null,
      comparables: [],
      advice: null,
      confidence: null,
      needsHumanReview: false,
      stale: false,
      assessmentId: null,
      aiJobId: null,
      configVersion: null,
      draftRevision: null,
      errorCode: null,
      errorMessage: null,
      canCheck: target.canCheck,
      cannotCheckReason: target.cannotCheckReason,
      updatedAt: null,
    };
  }

  const capturedRangeStart = row.capturedRangeStart ? dateToIsoDay(row.capturedRangeStart) : null;
  const capturedRangeEnd = row.capturedRangeEnd ? dateToIsoDay(row.capturedRangeEnd) : null;

  return {
    status: row.status,
    rating: row.rating,
    label: labelForAssessment(row),
    advisoryLabel: BUDGET_REALISM_ADVISORY_LABEL,
    budgetPaisa: toSafePaisa(row.budgetPaisa),
    category: row.category,
    medianPaisa: row.medianPaisa !== null ? toSafePaisa(row.medianPaisa) : null,
    ratio: row.ratio,
    ratioBasisPoints: row.ratio !== null ? Math.floor(row.ratio * 10_000 + 1e-9) : null,
    sampleCount: row.sampleCount,
    capturedOn: capturedRangeEnd,
    capturedRangeStart,
    capturedRangeEnd,
    comparables: coerceStoredComparables(row.comparables),
    advice: row.advice,
    confidence: row.confidence,
    needsHumanReview: row.needsHumanReview,
    stale: target.stale,
    assessmentId: row.id,
    aiJobId: row.aiJobId,
    configVersion: row.configVersion,
    draftRevision: row.draftRevision,
    errorCode: row.errorCode,
    errorMessage: row.errorMessage,
    canCheck: target.canCheck,
    cannotCheckReason: target.cannotCheckReason,
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function assertPrdGate(accountId: string): Promise<void> {
  let gate;
  try {
    gate = await verifyCanCreateOrPublishPrd(accountId);
  } catch (error) {
    if (error instanceof OnboardingServiceError) {
      throw new BudgetRealismServiceError("ACCOUNT_NOT_FOUND", 404, "Account not found.");
    }
    throw error;
  }
  if (!gate.allowed) {
    throw new BudgetRealismServiceError("PRD_GATE_LOCKED", 403, gate.message, {
      gateCode: gate.code,
    });
  }
}

async function computeStale(
  assessment: PrdBudgetAssessment,
  projectId: string,
  targetContent: PrdContent,
  categoryRecords: readonly MarketRateRecord[],
  prereqOk: boolean,
): Promise<boolean> {
  if (!prereqOk) return true;
  if (assessment.category !== targetContent.category) return true;
  if (toSafePaisa(assessment.budgetPaisa) !== targetContent.budgetPaisa) return true;

  if (assessment.aiJobId) {
    const job = await db.aiJob.findUnique({
      where: { id: assessment.aiJobId },
      select: { input: true },
    });
    const parsedInput = job ? cap02InputSchema.safeParse(job.input) : null;
    if (parsedInput?.success) {
      return !isCap02InputCurrent(parsedInput.data, projectId, targetContent, categoryRecords);
    }
  }

  // Immediate InsufficientSampleData (no AI job because category had 0 market rates):
  // becomes stale if market rates are later added for the category.
  if (categoryRecords.length > 0 && assessment.aiJobId === null) {
    return true;
  }
  return false;
}

/**
 * Reads the latest CAP-02 budget realism assessment for a project (or specific frozen PRD version).
 * Reconciles any `Pending` assessment whose linked `AiJob` has already reached a terminal state.
 * Clean read seam consumed by Studio UI and Ticket #16.
 */
export async function getBudgetRealism(
  projectId: string,
  opts: GetBudgetRealismOptions = {},
): Promise<BudgetRealismDto> {
  if (typeof projectId !== "string" || projectId.length === 0 || projectId.length > 64) {
    throw new ScopingServiceError("PROJECT_NOT_FOUND", 404, "Project not found.");
  }

  const project = await db.project.findFirst({
    where: opts.accountId ? { id: projectId, ownerId: opts.accountId } : { id: projectId },
    select: { id: true, draft: true, draftRevision: true },
  });
  if (!project) {
    throw new ScopingServiceError("PROJECT_NOT_FOUND", 404, "Project not found.");
  }

  let targetContent: PrdContent;
  if (opts.prdVersionId) {
    const version = await db.prdVersion.findFirst({
      where: { id: opts.prdVersionId, projectId },
      select: { content: true },
    });
    if (!version) {
      throw new ScopingServiceError("VERSION_NOT_FOUND", 404, "PRD version not found.");
    }
    targetContent = coerceStoredPrdContent(version.content);
  } else {
    targetContent = coerceStoredPrdContent(project.draft);
  }

  const prereq = checkBudgetRealismPrerequisites(targetContent);

  let latest = await db.prdBudgetAssessment.findFirst({
    where: { projectId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });

  if (latest && latest.status === "Pending" && latest.aiJobId) {
    const reconciled = await finalizeBudgetAssessmentFromAiJob(latest.aiJobId);
    if (reconciled) latest = reconciled;
  }

  if (!latest) {
    return toDto(null, {
      content: targetContent,
      canCheck: prereq.ok,
      cannotCheckReason: prereq.ok ? null : prereq.message,
      stale: false,
    });
  }

  const categoryRecords = prereq.ok
    ? await listMarketRatesByCategory(targetContent.category)
    : [];
  const stale = await computeStale(latest, projectId, targetContent, categoryRecords, prereq.ok);

  return toDto(latest, {
    content: targetContent,
    canCheck: prereq.ok,
    cannotCheckReason: prereq.ok ? null : prereq.message,
    stale,
  });
}

/**
 * Triggers (or retries) a CAP-02 budget realism assessment on the Client's adopted PRD draft (R08).
 * - If the project's category has 0 market-rate records in DB, persists an immediate
 *   `InsufficientSampleData` assessment without wasting an AI call (never fabricates).
 * - Otherwise submits `CAP-02` through `submitAiJob` and links a `Pending` `PrdBudgetAssessment`;
 *   code verifies all returned IDs and computes exact FR-078 bands on completion.
 * - If AI is unavailable or budget-exhausted, persists an honest `Failed` ("Check pending") state.
 */
export async function requestBudgetRealismCheck(
  accountId: string,
  projectId: string,
  opts: RequestBudgetRealismOptions = {},
): Promise<RequestBudgetRealismResult> {
  // Ownership check first so non-owners always receive PROJECT_NOT_FOUND (404).
  const owned = await getOwnedPrdDraft(accountId, projectId);
  await assertPrdGate(accountId);

  const draft = owned.draft;
  const prereq = checkBudgetRealismPrerequisites(draft);
  if (!prereq.ok) {
    throw new BudgetRealismServiceError(prereq.code, 400, prereq.message);
  }

  const budgetPaisa = draft.budgetPaisa!;
  const categoryRecords = await listMarketRatesByCategory(draft.category);

  // Empty category -> honest InsufficientSampleData immediately (0 valid comparables, no AI call).
  if (categoryRecords.length === 0) {
    const row = await db.prdBudgetAssessment.create({
      data: {
        projectId,
        prdVersionId: opts.prdVersionId ?? null,
        draftRevision: owned.draftRevision,
        category: draft.category,
        budgetPaisa: BigInt(budgetPaisa),
        aiJobId: null,
        configVersion: null,
        status: "Completed",
        rating: "InsufficientSampleData",
        medianPaisa: null,
        ratio: null,
        sampleCount: 0,
        capturedRangeStart: null,
        capturedRangeEnd: null,
        comparables: [] as Prisma.InputJsonValue,
        advice: "No PKR reference market-rate records exist for this category yet.",
        confidence: null,
        needsHumanReview: false,
      },
    });
    return {
      status: "Completed",
      aiJobId: null,
      deduplicated: false,
      assessment: toDto(row, {
        content: draft,
        canCheck: true,
        cannotCheckReason: null,
        stale: false,
      }),
    };
  }

  const input = buildCap02Input(projectId, draft, categoryRecords);

  let submission;
  try {
    submission = await submitAiJob({ accountId, functionId: "CAP-02", input });
  } catch (error) {
    if (error instanceof AiServiceError && error.code === "AI_QUEUE_UNAVAILABLE") {
      const failedRow = await db.prdBudgetAssessment.create({
        data: {
          projectId,
          prdVersionId: opts.prdVersionId ?? null,
          draftRevision: owned.draftRevision,
          category: draft.category,
          budgetPaisa: BigInt(budgetPaisa),
          aiJobId: null,
          configVersion: null,
          status: "Failed",
          rating: null,
          sampleCount: 0,
          comparables: [] as Prisma.InputJsonValue,
          errorCode: error.code,
          errorMessage: error.message,
        },
      });
      return {
        status: "Failed",
        aiJobId: null,
        deduplicated: false,
        assessment: toDto(failedRow, {
          content: draft,
          canCheck: true,
          cannotCheckReason: null,
          stale: false,
        }),
      };
    }
    throw error;
  }

  const aiJob = await db.aiJob.findUnique({
    where: { id: submission.jobId },
    include: { configVersion: true },
  });
  const configVersion = aiJob?.configVersion.version ?? null;

  if (submission.deduplicated) {
    const existing = await db.prdBudgetAssessment.findUnique({
      where: { aiJobId: submission.jobId },
    });
    if (existing) {
      const current =
        existing.status === "Pending"
          ? ((await finalizeBudgetAssessmentFromAiJob(submission.jobId)) ?? existing)
          : existing;
      return {
        status: current.status,
        aiJobId: submission.jobId,
        deduplicated: true,
        assessment: toDto(current, {
          content: draft,
          canCheck: true,
          cannotCheckReason: null,
          stale: false,
        }),
      };
    }
  }

  if (submission.status === "BudgetExhausted") {
    const failedRow = await db.prdBudgetAssessment.create({
      data: {
        projectId,
        prdVersionId: opts.prdVersionId ?? null,
        draftRevision: owned.draftRevision,
        category: draft.category,
        budgetPaisa: BigInt(budgetPaisa),
        aiJobId: submission.jobId,
        configVersion,
        status: "Failed",
        rating: null,
        sampleCount: 0,
        comparables: [] as Prisma.InputJsonValue,
        errorCode: "AI_BUDGET_EXHAUSTED",
        errorMessage: "The monthly AI token budget is exhausted.",
      },
    });
    return {
      status: "Failed",
      aiJobId: submission.jobId,
      deduplicated: false,
      assessment: toDto(failedRow, {
        content: draft,
        canCheck: true,
        cannotCheckReason: null,
        stale: false,
      }),
    };
  }

  const created = await db.prdBudgetAssessment.create({
    data: {
      projectId,
      prdVersionId: opts.prdVersionId ?? null,
      draftRevision: owned.draftRevision,
      category: draft.category,
      budgetPaisa: BigInt(budgetPaisa),
      aiJobId: submission.jobId,
      configVersion,
      status: "Pending",
      rating: null,
      sampleCount: 0,
      comparables: [] as Prisma.InputJsonValue,
    },
  });

  // Guard against fast worker completion racing ahead of the assessment row insert.
  const settled = (await finalizeBudgetAssessmentFromAiJob(submission.jobId)) ?? created;

  return {
    status: settled.status,
    aiJobId: submission.jobId,
    deduplicated: false,
    assessment: toDto(settled, {
      content: draft,
      canCheck: true,
      cannotCheckReason: null,
      stale: false,
    }),
  };
}
