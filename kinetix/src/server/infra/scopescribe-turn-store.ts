import type { Prisma } from "../../generated/prisma/client";
import type { Ag01TurnOutput } from "../rules/ai-functions";
import { db } from "./db";

/**
 * Worker-safe persistence bridge for ScopeScribe chat turns (no `server-only`: imported by
 * `src/worker/ai-runtime.ts` and `src/server/scopescribe-chat-service.ts`).
 *
 * Strict R08 invariant: this module only writes to `ScopeScribeTurn` and `ScopeScribeSuggestion`.
 * It never touches `Project.draft` or `PrdVersion`.
 */

export async function completeScopeScribeTurnForJob(input: {
  jobId: string;
  configVersionId: string;
  output: Ag01TurnOutput;
  confidence: number | null;
  needsHumanReview: boolean;
}): Promise<boolean> {
  const existing = await db.scopeScribeTurn.findFirst({
    where: { aiJobId: input.jobId },
    select: { id: true, status: true },
  });
  if (!existing || existing.status !== "Pending") return false;

  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`scopescribe-turn:${existing.id}`}))`;

    const current = await tx.scopeScribeTurn.findUnique({
      where: { id: existing.id },
      select: { id: true, projectId: true, status: true, aiJobId: true },
    });
    if (!current || current.aiJobId !== input.jobId || current.status !== "Pending") {
      return false;
    }

    await tx.scopeScribeTurn.update({
      where: { id: current.id },
      data: {
        status: "Answered",
        configVersionId: input.configVersionId,
        reply: input.output.reply,
        questions: input.output.questions as unknown as Prisma.InputJsonValue,
        confidence: input.confidence,
        needsHumanReview: input.needsHumanReview,
        errorCode: null,
        errorMessage: null,
      },
    });

    if (input.output.suggestions.length > 0) {
      await tx.scopeScribeSuggestion.createMany({
        data: input.output.suggestions.map((suggestion, position) => ({
          turnId: current.id,
          projectId: current.projectId,
          position,
          section: suggestion.section,
          text: suggestion.text,
          rationale: suggestion.rationale,
          status: "Pending",
        })),
        skipDuplicates: true,
      });
    }

    return true;
  });
}

export async function failScopeScribeTurnForJob(input: {
  jobId: string;
  errorCode: string;
  errorMessage: string;
  configVersionId?: string | null;
}): Promise<boolean> {
  const existing = await db.scopeScribeTurn.findFirst({
    where: { aiJobId: input.jobId, status: "Pending" },
    select: { id: true },
  });
  if (!existing) return false;

  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`scopescribe-turn:${existing.id}`}))`;

    const updated = await tx.scopeScribeTurn.updateMany({
      where: { id: existing.id, aiJobId: input.jobId, status: "Pending" },
      data: {
        status: "Failed",
        errorCode: input.errorCode,
        errorMessage: input.errorMessage,
        ...(input.configVersionId ? { configVersionId: input.configVersionId } : {}),
      },
    });

    return updated.count > 0;
  });
}
