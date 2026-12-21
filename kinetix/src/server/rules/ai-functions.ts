import { z } from "zod";
import type { AiFunctionId } from "./ai";
import { cap02Definition } from "./budget-realism";
import { cap03ExplanationDefinition } from "./matching";
import {
  type Cap01Input,
  type Cap01Output,
  buildCap01Prompt,
  cap01InputSchema,
  cap01OutputSchema,
} from "./readiness";
import {
  PRD_FIELD_LABELS,
  PRD_TEXT_MAX_LENGTH,
  PRD_TEXT_SECTION_KEYS,
  PRD_TITLE_MAX_LENGTH,
} from "./scoping";
import { cap07ScreeningDefinition } from "./screening";
import {
  AG01_HISTORY_REPLY_MAX_LENGTH,
  AG01_HISTORY_TURN_LIMIT,
  AG01_MAX_QUESTIONS,
  AG01_MAX_SUGGESTIONS,
  AG01_REPLY_MAX_LENGTH,
  AG01_SUGGESTION_MAX_LENGTH,
  CHAT_MESSAGE_MAX_LENGTH,
  CHAT_MESSAGE_MIN_LENGTH,
} from "./scopescribe-chat";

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

// ── AG-01 conversational ScopeScribe turn (#13) ───────────────────────────

const sectionKeySchema = z.enum(PRD_TEXT_SECTION_KEYS);

const ag01TurnInput = z
  .object({
    projectId: z.string().min(1).max(64),
    message: z.string().trim().min(CHAT_MESSAGE_MIN_LENGTH).max(CHAT_MESSAGE_MAX_LENGTH),
    history: z
      .array(
        z
          .object({
            client: z.string().max(CHAT_MESSAGE_MAX_LENGTH),
            scopescribe: z.string().max(AG01_HISTORY_REPLY_MAX_LENGTH),
          })
          .strict(),
      )
      .max(AG01_HISTORY_TURN_LIMIT)
      .default([]),
    draft: z
      .object({
        title: z.string().max(PRD_TITLE_MAX_LENGTH),
        category: z.string().max(200),
        sections: z.partialRecord(sectionKeySchema, z.string().max(PRD_TEXT_MAX_LENGTH)),
        missing: z.array(sectionKeySchema).max(PRD_TEXT_SECTION_KEYS.length),
      })
      .strict()
      .default({ title: "", category: "", sections: {}, missing: [...PRD_TEXT_SECTION_KEYS] }),
  })
  .strict();

// Key order matters: `reply` streams first so the rail can show it token by token.
const ag01TurnOutput = z
  .object({
    reply: z
      .string()
      .min(1)
      .max(AG01_REPLY_MAX_LENGTH)
      .describe("Two to four plain sentences to the Client answering their message."),
    questions: z
      .array(z.string().min(1).max(300))
      .max(AG01_MAX_QUESTIONS)
      .describe("Clarifying questions about the most important gaps in the PRD."),
    suggestions: z
      .array(
        z
          .object({
            section: sectionKeySchema.describe("The PRD canvas section this text belongs in."),
            text: z
              .string()
              .min(1)
              .max(AG01_SUGGESTION_MAX_LENGTH)
              .describe("Text ready to add to that section, using only facts the Client stated."),
            rationale: z.string().min(1).max(300).describe("Why this helps, in one sentence."),
          })
          .strict(),
      )
      .max(AG01_MAX_SUGGESTIONS)
      .describe("Provisional additions to the PRD. The Client decides whether to adopt each one."),
    confidence: z.number().min(0).max(1).describe("Confidence in this turn, 0 to 1."),
  })
  .strict();

export type Ag01TurnInput = z.infer<typeof ag01TurnInput>;
export type Ag01TurnOutput = z.infer<typeof ag01TurnOutput>;
export type Ag01Suggestion = Ag01TurnOutput["suggestions"][number];

function formatAg01Prompt(input: Ag01TurnInput): string {
  const lines: string[] = ["Current PRD draft (only what the Client has adopted):"];
  lines.push(`- Title: ${input.draft.title || "(none)"}`);
  lines.push(`- Category: ${input.draft.category || "(none)"}`);
  for (const key of PRD_TEXT_SECTION_KEYS) {
    const value = input.draft.sections[key];
    if (value) lines.push(`- ${key} (${PRD_FIELD_LABELS[key]}):\n${value}`);
  }
  lines.push(
    `Empty sections: ${input.draft.missing.length ? input.draft.missing.join(", ") : "none"}.`,
  );
  if (input.history.length) {
    lines.push("", "Conversation so far:");
    for (const turn of input.history) {
      lines.push(`Client: ${turn.client}`, `ScopeScribe: ${turn.scopescribe}`);
    }
  }
  lines.push("", `Client's new message:\n"""\n${input.message}\n"""`, "");
  lines.push(
    "Reply to the Client, ask up to 5 clarifying questions about the biggest gaps, and offer up to 6 suggestions.",
    `Each suggestion targets exactly one section key from: ${PRD_TEXT_SECTION_KEYS.join(", ")}.`,
    "Write suggestion text so it can be pasted into that section as is, one item per line.",
    "Use only facts the Client stated. Never invent budgets, dates, names or numbers.",
    "Do not repeat text that is already in the draft.",
  );
  return lines.join("\n");
}

/** AG-01 conversational turn: Client message + adopted draft + history → reply, questions, provisional suggestions. */
export const ag01TurnDefinition: AiFunctionDefinition<Ag01TurnInput, Ag01TurnOutput> = {
  id: "AG-01",
  inputSchema: ag01TurnInput,
  outputSchema: ag01TurnOutput,
  buildPrompt: formatAg01Prompt,
  confidenceOf: (output) => output.confidence,
};

/** CAP-01 scope clarity & 20-item readiness evaluation (Ticket #14). */
export const cap01ClarityDefinition: AiFunctionDefinition<Cap01Input, Cap01Output> = {
  id: "CAP-01",
  inputSchema: cap01InputSchema,
  outputSchema: cap01OutputSchema,
  buildPrompt: (input) => buildCap01Prompt(input.content),
  confidenceOf: (output) => output.confidence,
};

export const AI_FUNCTION_DEFINITIONS: Partial<Record<AiFunctionId, AiFunctionDefinition>> = {
  "AG-01": ag01TurnDefinition as AiFunctionDefinition,
  "CAP-01": cap01ClarityDefinition as AiFunctionDefinition,
  "CAP-02": cap02Definition as AiFunctionDefinition,
  "CAP-03": cap03ExplanationDefinition as AiFunctionDefinition,
  "CAP-07": cap07ScreeningDefinition as AiFunctionDefinition,
};

export function getAiFunctionDefinition(id: AiFunctionId): AiFunctionDefinition | undefined {
  return AI_FUNCTION_DEFINITIONS[id];
}
