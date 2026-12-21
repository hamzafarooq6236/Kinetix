import type {
  MarketRate,
  PrdBudgetAssessment,
  Prisma,
  PrismaClient,
} from "../../generated/prisma/client";
import {
  cap02InputSchema,
  cap02OutputSchema,
  evaluateBudgetRealism,
} from "../rules/budget-realism";
import {
  DEFAULT_MARKET_RATES,
  type MarketRateRecord,
  parseMarketRateRecords,
} from "../rules/market-rates";
import { db } from "./db";

/**
 * Market-rate and CAP-02 assessment persistence (Ticket #15, Module 2).
 * No `server-only`: shared by the Next.js service layer, `prisma/seed.ts`, and the BullMQ worker.
 *
 * All money values are stored as integer paisa (`BigInt` in Postgres) and converted safely to
 * integer `number` within `MAX_BUDGET_PAISA` for rule evaluation and JSON transport.
 */

export type BudgetDbClient = PrismaClient | Prisma.TransactionClient;

export function dateToIsoDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function isoDayToUtcDate(day: string): Date {
  return new Date(`${day}T00:00:00.000Z`);
}

export function toSafePaisa(value: bigint): number {
  const num = Number(value);
  if (!Number.isSafeInteger(num)) {
    throw new Error(`Paisa value ${value.toString()} exceeds Number.MAX_SAFE_INTEGER.`);
  }
  return num;
}

export function toMarketRateRecord(row: MarketRate): MarketRateRecord {
  return {
    id: row.id,
    category: row.category,
    title: row.title,
    scopeSummary: row.scopeSummary,
    amountPaisa: toSafePaisa(row.amountPaisa),
    durationWeeks: row.durationWeeks,
    capturedOn: dateToIsoDay(row.capturedOn),
    source: row.source,
  };
}

/**
 * Idempotently upserts PKR category market-rate records. Validates every record (integer paisa,
 * known category, unique well-formed ID, valid calendar date) before touching the database.
 */
export async function seedMarketRates(
  records: readonly MarketRateRecord[] = DEFAULT_MARKET_RATES,
  client: BudgetDbClient = db,
): Promise<{ count: number }> {
  const validated = parseMarketRateRecords(records);
  for (const record of validated) {
    const data = {
      category: record.category,
      title: record.title,
      scopeSummary: record.scopeSummary,
      amountPaisa: BigInt(record.amountPaisa),
      durationWeeks: record.durationWeeks,
      capturedOn: isoDayToUtcDate(record.capturedOn),
      source: record.source,
    };
    await client.marketRate.upsert({
      where: { id: record.id },
      update: data,
      create: { id: record.id, ...data },
    });
  }
  return { count: validated.length };
}

/** Category market-rate records ordered newest-captured first, then by ID. */
export async function listMarketRatesByCategory(
  category: string,
  client: BudgetDbClient = db,
): Promise<MarketRateRecord[]> {
  if (!category) return [];
  const rows = await client.marketRate.findMany({
    where: { category },
    orderBy: [{ capturedOn: "desc" }, { id: "asc" }],
  });
  return rows.map(toMarketRateRecord);
}

/** Looks up market-rate records across ALL categories so verification can distinguish wrong category vs unknown ID. */
export async function findMarketRatesByIds(
  ids: readonly string[],
  client: BudgetDbClient = db,
): Promise<Map<string, MarketRateRecord>> {
  const unique = [...new Set(ids.map((id) => id.trim()).filter(Boolean))];
  if (unique.length === 0) return new Map();
  const rows = await client.marketRate.findMany({
    where: { id: { in: unique } },
  });
  return new Map(rows.map((row) => [row.id, toMarketRateRecord(row)]));
}

/**
 * Finalizes a `Pending` `PrdBudgetAssessment` once its linked CAP-02 `AiJob` reaches a terminal
 * state (`Completed`, `Failed`, or `BudgetExhausted`).
 *
 * Uses a PostgreSQL transaction advisory lock keyed on `aiJobId` so eager worker finalization and
 * read-time reconciliation can race safely without duplicating or overwriting work.
 * Code re-queries DB `MarketRate` rows and computes exact BigInt median + FR-078 bands; AI output
 * never supplies prices, medians, or ratings.
 */
export async function finalizeBudgetAssessmentFromAiJob(
  aiJobId: string,
  client: PrismaClient = db,
): Promise<PrdBudgetAssessment | null> {
  return client.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`cap02-finalize:${aiJobId}`}))`;

    const assessment = await tx.prdBudgetAssessment.findUnique({
      where: { aiJobId },
    });
    if (!assessment || assessment.status !== "Pending") {
      return assessment;
    }

    const job = await tx.aiJob.findUnique({
      where: { id: aiJobId },
      include: { configVersion: true },
    });
    if (!job) return assessment;

    if (job.status === "Queued" || job.status === "Running" || job.status === "Retrying") {
      return assessment;
    }

    if (job.status === "Failed" || job.status === "BudgetExhausted") {
      return tx.prdBudgetAssessment.update({
        where: { id: assessment.id },
        data: {
          status: "Failed",
          rating: null,
          configVersion: job.configVersion.version,
          medianPaisa: null,
          ratio: null,
          sampleCount: 0,
          capturedRangeStart: null,
          capturedRangeEnd: null,
          comparables: [] as Prisma.InputJsonValue,
          advice: null,
          confidence: null,
          needsHumanReview: false,
          errorCode:
            job.errorCode ??
            (job.status === "BudgetExhausted" ? "AI_BUDGET_EXHAUSTED" : "AI_UNAVAILABLE"),
          errorMessage:
            job.errorMessage ?? "The budget realism check could not complete. Try again shortly.",
        },
      });
    }

    // Completed job: strictly validate input + output and verify all cited IDs against DB records.
    const parsedInput = cap02InputSchema.safeParse(job.input);
    const parsedOutput = cap02OutputSchema.safeParse(job.result);
    if (!parsedInput.success || !parsedOutput.success) {
      return tx.prdBudgetAssessment.update({
        where: { id: assessment.id },
        data: {
          status: "Failed",
          rating: null,
          configVersion: job.configVersion.version,
          medianPaisa: null,
          ratio: null,
          sampleCount: 0,
          capturedRangeStart: null,
          capturedRangeEnd: null,
          comparables: [] as Prisma.InputJsonValue,
          advice: null,
          confidence: null,
          needsHumanReview: false,
          errorCode: "SCHEMA_INVALID",
          errorMessage: "CAP-02 returned output that could not be verified.",
        },
      });
    }

    const offeredIds = parsedInput.data.candidates.map((c) => c.id);
    const citedIds = parsedOutput.data.selectedComparables.map((c) => c.id);
    const records = await findMarketRatesByIds([...offeredIds, ...citedIds], tx);

    const evaluation = evaluateBudgetRealism({
      budgetPaisa: toSafePaisa(assessment.budgetPaisa),
      category: parsedInput.data.category,
      selections: parsedOutput.data.selectedComparables,
      offeredIds: new Set(offeredIds),
      records,
    });

    return tx.prdBudgetAssessment.update({
      where: { id: assessment.id },
      data: {
        status: "Completed",
        rating: evaluation.rating,
        configVersion: job.configVersion.version,
        medianPaisa: evaluation.medianPaisa !== null ? BigInt(evaluation.medianPaisa) : null,
        ratio: evaluation.ratio,
        sampleCount: evaluation.sampleCount,
        capturedRangeStart: evaluation.capturedRangeStart
          ? isoDayToUtcDate(evaluation.capturedRangeStart)
          : null,
        capturedRangeEnd: evaluation.capturedRangeEnd
          ? isoDayToUtcDate(evaluation.capturedRangeEnd)
          : null,
        comparables: evaluation.comparables as unknown as Prisma.InputJsonValue,
        advice: parsedOutput.data.advice,
        confidence: parsedOutput.data.confidence,
        needsHumanReview: job.needsHumanReview,
        errorCode: null,
        errorMessage: null,
      },
    });
  });
}
