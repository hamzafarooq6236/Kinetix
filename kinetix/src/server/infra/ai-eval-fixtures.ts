import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import {
  type AiEvalFixtureByRunnableSet,
  type AiEvalFixtureFile,
  type AiEvalReviewSummary,
  type RecallAt5FixtureData,
  type RunnableAiEvalSetId,
  RUNNABLE_AI_EVAL_SET_IDS,
  parseAiEvalFixtureFile,
  parseRecallAt5Fixtures,
  summarizeAiEvalReview,
} from "../rules/ai-eval";

/**
 * Frozen AI evaluation fixtures on disk (Ticket #21). Files live in `kinetix/eval/fixtures/` and are
 * validated by the pure rules in `rules/ai-eval.ts`; the SHA-256 of the exact file bytes is stored
 * with every run so a result can be traced to the labels it was scored against.
 */

export const AI_EVAL_FIXTURE_FILES: Readonly<Record<RunnableAiEvalSetId, string>> = {
  "prd-completeness": "prd-completeness.json",
  "cap01-agreement": "cap01-agreement.json",
  "cap02-agreement": "cap02-agreement.json",
  "cap07-agreement": "cap07-agreement.json",
};

export const RECALL_AT_5_FIXTURE_FILES = {
  briefs: "recall-at-5/briefs.json",
  profiles: "recall-at-5/profiles.json",
} as const;

export function defaultAiEvalFixtureDir(): string {
  return path.join(process.cwd(), "eval", "fixtures");
}

export interface LoadedAiEvalFixtureSet<K extends RunnableAiEvalSetId = RunnableAiEvalSetId> {
  setId: K;
  file: AiEvalFixtureFile<AiEvalFixtureByRunnableSet[K]>;
  sha256: string;
  review: AiEvalReviewSummary;
}

export async function loadAiEvalFixtureSet<K extends RunnableAiEvalSetId>(
  setId: K,
  dir: string = defaultAiEvalFixtureDir(),
): Promise<LoadedAiEvalFixtureSet<K>> {
  const bytes = await readFile(path.join(dir, AI_EVAL_FIXTURE_FILES[setId]));
  const file = parseAiEvalFixtureFile(setId, JSON.parse(bytes.toString("utf8")));
  return {
    setId,
    file,
    sha256: createHash("sha256").update(bytes).digest("hex"),
    review: summarizeAiEvalReview(file.fixtures),
  };
}

export async function loadAllAiEvalFixtureSets(
  dir: string = defaultAiEvalFixtureDir(),
): Promise<LoadedAiEvalFixtureSet[]> {
  return Promise.all(RUNNABLE_AI_EVAL_SET_IDS.map((setId) => loadAiEvalFixtureSet(setId, dir)));
}

/** EXTENSION POINT (post-#18): the drafted recall@5 briefs + 50 evaluation profiles. */
export async function loadRecallAt5Fixtures(
  dir: string = defaultAiEvalFixtureDir(),
): Promise<RecallAt5FixtureData & { review: AiEvalReviewSummary }> {
  const [briefs, profiles] = await Promise.all([
    readFile(path.join(dir, RECALL_AT_5_FIXTURE_FILES.briefs), "utf8"),
    readFile(path.join(dir, RECALL_AT_5_FIXTURE_FILES.profiles), "utf8"),
  ]);
  const data = parseRecallAt5Fixtures(JSON.parse(briefs), JSON.parse(profiles));
  return { ...data, review: summarizeAiEvalReview(data.briefs.fixtures) };
}
