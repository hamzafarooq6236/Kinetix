import "server-only";
import { z } from "zod";
import { ensureAiConfigSeeded } from "@/server/ai-service";
import {
  enqueuePrdEmbeddingRefresh,
  enqueueProfileEmbeddingRefresh,
} from "@/server/infra/ai-queue";
import { logWarn } from "@/server/infra/logger";
import * as vectors from "@/server/infra/vector-repository";
import { computeTextHash } from "@/server/rules/embedding";

/**
 * EmbeddingService (Module 3 / Ticket #17): the app-side entry point for semantic vectors.
 * Profile and PRD changes only ENQUEUE a refresh on the AI queue; the worker
 * (`src/worker/embedding-runtime.ts`) embeds, normalises and stores. A queue outage never fails
 * or blocks the edit that triggered it — the next change (or a manual re-request) catches up.
 */

export interface EmbeddingRefreshRequest {
  queued: boolean;
}

/** Upper bound on how long an edit waits for the enqueue (e.g. Redis unreachable). */
export const EMBEDDING_ENQUEUE_TIMEOUT_MS = 2_000;

async function withEnqueueTimeout(work: Promise<void>): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("Embedding refresh enqueue timed out.")), EMBEDDING_ENQUEUE_TIMEOUT_MS);
  });
  try {
    await Promise.race([work, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/** Call after any committed change to a Freelancer profile or its approved/expired evidence. */
export async function requestProfileEmbeddingRefresh(accountId: string): Promise<EmbeddingRefreshRequest> {
  try {
    await withEnqueueTimeout(
      ensureAiConfigSeeded().then(() => enqueueProfileEmbeddingRefresh(accountId)),
    );
    return { queued: true };
  } catch (error) {
    logWarn("embedding.profile_refresh_enqueue_failed", {
      accountId,
      error: error instanceof Error ? error.message : String(error),
    });
    return { queued: false };
  }
}

const prdRefreshInput = z
  .object({
    projectId: z.string().trim().min(1),
    prdVersionId: z.string().trim().min(1),
    prdVersionNumber: z.number().int().positive(),
    ownerAccountId: z.string().trim().min(1),
    text: z.string().trim().min(1).max(50_000),
    skills: z.array(z.string().max(200)).max(100).default([]),
  })
  .strict();

export type PrdEmbeddingRefreshInput = z.input<typeof prdRefreshInput>;

/** Call when a PrdVersion becomes Published (#16/#18): stores the holistic PRD vector asynchronously. */
export async function requestPrdEmbeddingRefresh(
  input: PrdEmbeddingRefreshInput,
): Promise<EmbeddingRefreshRequest> {
  const parsed = prdRefreshInput.parse(input);
  try {
    await withEnqueueTimeout(ensureAiConfigSeeded().then(() => enqueuePrdEmbeddingRefresh(parsed)));
    return { queued: true };
  } catch (error) {
    logWarn("embedding.prd_refresh_enqueue_failed", {
      projectId: parsed.projectId,
      error: error instanceof Error ? error.message : String(error),
    });
    return { queued: false };
  }
}

export interface ProfileEmbeddingStatus {
  hasProfileVector: boolean;
  model: string | null;
  textHash: string | null;
  skills: Array<{ skill: string; model: string }>;
}

/** Read-only view of what is stored for a Freelancer (for diagnostics and the admin registry). */
export async function getProfileEmbeddingStatus(accountId: string): Promise<ProfileEmbeddingStatus> {
  const [meta, links] = await Promise.all([
    vectors.getProfileEmbeddingMeta(accountId),
    vectors.listProfileSkillLinks(accountId),
  ]);
  return {
    hasProfileVector: Boolean(meta),
    model: meta?.model ?? null,
    textHash: meta?.textHash ?? null,
    skills: links.map((l) => ({ skill: l.skill, model: l.model })),
  };
}

/** Hash used for the `textHash + model` cache (exposed for seed fixture generation, #20). */
export function embeddingTextHash(text: string): string {
  return computeTextHash(text);
}
