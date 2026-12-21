import { z } from "zod";
import type { AiFunctionId } from "./ai";
import { cap02Definition } from "./budget-realism";

/**
 * Runnable AI function definitions (strict Zod input/output + prompt builder).
 * Later tickets (#13 AG-01 rail, #14 CAP-01, #15 CAP-02, ...) add or extend entries here; the
 * runtime in `ai-service.ts` + `src/worker/ai-runtime.ts` stays unchanged.
 */
export interface AiFunctionDefinition<I = unknown, O = unknown> {
  id: AiFunctionId;
  inputSchema: z.ZodType<I>;
  outputSchema: z.ZodType<O>;
  buildPrompt(input: I): string;
  /** Confidence used for threshold gating (`NeedsHumanReview`), or null when not applicable. */
  confidenceOf(output: O): number | null;
}

const ag01TracerInput = z
  .object({ brief: z.string().trim().min(10).max(4000) })
  .strict();

const ag01TracerOutput = z
  .object({
    summary: z.string().min(1).describe("One-paragraph restatement of the brief."),
    questions: z
      .array(z.string().min(1))
      .min(1)
      .max(5)
      .describe("Clarifying questions that would most improve the PRD."),
    confidence: z.number().min(0).max(1).describe("Confidence in the summary, 0 to 1."),
  })
  .strict();

export type Ag01TracerInput = z.infer<typeof ag01TracerInput>;
export type Ag01TracerOutput = z.infer<typeof ag01TracerOutput>;

/** AG-01 runtime tracer turn: rough brief → summary + clarifying questions (extended by #13). */
export const ag01TracerDefinition: AiFunctionDefinition<Ag01TracerInput, Ag01TracerOutput> = {
  id: "AG-01",
  inputSchema: ag01TracerInput,
  outputSchema: ag01TracerOutput,
  buildPrompt: (input) =>
    `Client brief:\n"""\n${input.brief}\n"""\nRestate the brief and ask up to 5 clarifying questions.`,
  confidenceOf: (output) => output.confidence,
};

export const AI_FUNCTION_DEFINITIONS: Partial<Record<AiFunctionId, AiFunctionDefinition>> = {
  "AG-01": ag01TracerDefinition as AiFunctionDefinition,
  "CAP-02": cap02Definition as AiFunctionDefinition,
};

export function getAiFunctionDefinition(id: AiFunctionId): AiFunctionDefinition | undefined {
  return AI_FUNCTION_DEFINITIONS[id];
}
