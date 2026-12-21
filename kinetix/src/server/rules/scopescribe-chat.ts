import { z } from "zod";
import {
  PRD_TEXT_MAX_LENGTH,
  PRD_TEXT_SECTION_KEYS,
  type PrdContent,
  type PrdTextSectionKey,
} from "./scoping";

/**
 * AG-01 conversational ScopeScribe rail rules (Module 2, Ticket #13).
 * Pure functions only: no Prisma, no network, no `process.env`.
 *
 * R08: AI suggestions are provisional. Nothing here writes to the PRD; a suggestion only
 * reaches the draft through `mergeSuggestionIntoSection` when the Client adopts it.
 */

export const CHAT_MESSAGE_MIN_LENGTH = 2;
export const CHAT_MESSAGE_MAX_LENGTH = 4000;
export const AG01_HISTORY_TURN_LIMIT = 8;
export const AG01_HISTORY_REPLY_MAX_LENGTH = 2000;
export const AG01_REPLY_MAX_LENGTH = 2000;
export const AG01_MAX_QUESTIONS = 5;
export const AG01_MAX_SUGGESTIONS = 6;
export const AG01_SUGGESTION_MAX_LENGTH = 2000;
/** How long after its job deadline a still-pending turn is shown as failed. */
export const TURN_OVERDUE_GRACE_MS = 30_000;

const chatMessageSchema = z
  .object({
    message: z
      .string()
      .trim()
      .min(CHAT_MESSAGE_MIN_LENGTH)
      .max(CHAT_MESSAGE_MAX_LENGTH),
  })
  .strict();

export type ChatMessageParse = { ok: true; message: string } | { ok: false; reason: string };

export function parseChatMessage(raw: unknown): ChatMessageParse {
  const parsed = chatMessageSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      reason: `Write a message of ${CHAT_MESSAGE_MIN_LENGTH}–${CHAT_MESSAGE_MAX_LENGTH} characters.`,
    };
  }
  return { ok: true, message: parsed.data.message };
}

export type SuggestionMerge =
  | { ok: true; value: string; changed: boolean }
  | { ok: false; reason: string };

/**
 * Adopting a suggestion appends it to the target section on its own line. Text the Client
 * already wrote is never rewritten, and adopting the same text twice changes nothing.
 */
export function mergeSuggestionIntoSection(current: string, suggestion: string): SuggestionMerge {
  const text = suggestion.trim();
  const existing = current.trimEnd();
  if (existing.trim().length === 0) {
    return text.length > PRD_TEXT_MAX_LENGTH
      ? { ok: false, reason: "This suggestion is longer than the section allows." }
      : { ok: true, value: text, changed: text !== current };
  }
  if (existing.split("\n").some((line) => line.trim() === text) || existing.includes(text)) {
    return { ok: true, value: existing, changed: existing !== current };
  }
  const value = `${existing}\n${text}`;
  if (value.length > PRD_TEXT_MAX_LENGTH) {
    return {
      ok: false,
      reason: `Adopting this would take the section past ${PRD_TEXT_MAX_LENGTH} characters. Shorten the section first.`,
    };
  }
  return { ok: true, value, changed: true };
}

/**
 * Structured AG-01 output streams as JSON text. This pulls the (possibly unfinished) `reply`
 * string out of that partial JSON so the rail can show it token by token.
 */
export function extractStreamingReply(partialJson: string): string {
  const keyMatch = /"reply"\s*:\s*"/.exec(partialJson);
  if (!keyMatch) return "";
  let out = "";
  let i = keyMatch.index + keyMatch[0].length;
  while (i < partialJson.length) {
    const ch = partialJson[i]!;
    if (ch === '"') return out;
    if (ch !== "\\") {
      out += ch;
      i += 1;
      continue;
    }
    const next = partialJson[i + 1];
    if (next === undefined) return out;
    if (next === "u") {
      const hex = partialJson.slice(i + 2, i + 6);
      if (hex.length < 4 || !/^[0-9a-fA-F]{4}$/.test(hex)) return out;
      out += String.fromCharCode(parseInt(hex, 16));
      i += 6;
      continue;
    }
    const simple: Record<string, string> = {
      n: "\n",
      t: "\t",
      r: "\r",
      b: "\b",
      f: "\f",
      '"': '"',
      "\\": "\\",
      "/": "/",
    };
    out += simple[next] ?? next;
    i += 2;
  }
  return out;
}

export interface Ag01DraftSnapshot {
  title: string;
  category: string;
  sections: Partial<Record<PrdTextSectionKey, string>>;
  missing: PrdTextSectionKey[];
}

/** The adopted draft as AG-01 sees it: non-empty text sections plus the list of empty ones. */
export function buildAg01DraftSnapshot(draft: PrdContent): Ag01DraftSnapshot {
  const sections: Partial<Record<PrdTextSectionKey, string>> = {};
  const missing: PrdTextSectionKey[] = [];
  for (const key of PRD_TEXT_SECTION_KEYS) {
    const value = draft[key].trim();
    if (value) sections[key] = value.slice(0, PRD_TEXT_MAX_LENGTH);
    else missing.push(key);
  }
  return { title: draft.title.trim(), category: draft.category.trim(), sections, missing };
}

export interface Ag01HistoryEntry {
  client: string;
  scopescribe: string;
}

/** The last answered turns (oldest first), bounded so prompts stay small. */
export function buildAg01History(
  answered: readonly { message: string; reply: string }[],
): Ag01HistoryEntry[] {
  return answered.slice(-AG01_HISTORY_TURN_LIMIT).map((turn) => ({
    client: turn.message.slice(0, CHAT_MESSAGE_MAX_LENGTH),
    scopescribe: turn.reply.slice(0, AG01_HISTORY_REPLY_MAX_LENGTH),
  }));
}

export function isTurnOverdue(deadlineAt: Date, now: Date): boolean {
  return now.getTime() > deadlineAt.getTime() + TURN_OVERDUE_GRACE_MS;
}
