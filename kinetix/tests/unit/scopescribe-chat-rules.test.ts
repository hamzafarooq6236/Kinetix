import { describe, expect, it } from "vitest";
import {
  AG01_HISTORY_TURN_LIMIT,
  buildAg01DraftSnapshot,
  buildAg01History,
  extractStreamingReply,
  isTurnOverdue,
  mergeSuggestionIntoSection,
  parseChatMessage,
} from "@/server/rules/scopescribe-chat";
import { AI_FUNCTION_DEFINITIONS } from "@/server/rules/ai-functions";
import { EMPTY_PRD_CONTENT, PRD_TEXT_MAX_LENGTH } from "@/server/rules/scoping";

describe("AG-01 chat message validation", () => {
  it("trims and accepts messages of 2 to 4000 characters", () => {
    expect(parseChatMessage({ message: "  I need a POS app  " })).toEqual({
      ok: true,
      message: "I need a POS app",
    });
    expect(parseChatMessage({ message: "x".repeat(4000) }).ok).toBe(true);
  });

  it("rejects empty, one-character, over-long, non-string and extra-field input", () => {
    expect(parseChatMessage({ message: "   " }).ok).toBe(false);
    expect(parseChatMessage({ message: "a" }).ok).toBe(false);
    expect(parseChatMessage({ message: "x".repeat(4001) }).ok).toBe(false);
    expect(parseChatMessage({ message: 42 }).ok).toBe(false);
    expect(parseChatMessage({ message: "hello there", accountId: "x" }).ok).toBe(false);
    expect(parseChatMessage(undefined).ok).toBe(false);
  });
});

describe("Adopt into Draft merge rule", () => {
  it("fills an empty section with the suggestion text", () => {
    expect(mergeSuggestionIntoSection("", "Android POS app")).toEqual({
      ok: true,
      value: "Android POS app",
      changed: true,
    });
    expect(mergeSuggestionIntoSection("  \n", "  Android POS app \n")).toMatchObject({
      value: "Android POS app",
    });
  });

  it("appends on a new line and never rewrites what the Client already wrote", () => {
    expect(mergeSuggestionIntoSection("Web console\n", "Android POS app")).toEqual({
      ok: true,
      value: "Web console\nAndroid POS app",
      changed: true,
    });
  });

  it("is idempotent when the section already contains the suggestion", () => {
    expect(mergeSuggestionIntoSection("Web console\nAndroid POS app", "Android POS app")).toEqual({
      ok: true,
      value: "Web console\nAndroid POS app",
      changed: false,
    });
  });

  it("refuses a merge that would exceed the section length limit", () => {
    const full = "x".repeat(PRD_TEXT_MAX_LENGTH - 3);
    const result = mergeSuggestionIntoSection(full, "more text");
    expect(result.ok).toBe(false);
  });
});

describe("streamed reply extraction from partial structured JSON", () => {
  it("returns nothing before the reply field starts", () => {
    expect(extractStreamingReply("")).toBe("");
    expect(extractStreamingReply('{"rep')).toBe("");
    expect(extractStreamingReply('{"reply":')).toBe("");
  });

  it("returns the reply text as it grows, without the closing quote", () => {
    expect(extractStreamingReply('{"reply":"Thanks — a PO')).toBe("Thanks — a PO");
    expect(extractStreamingReply('{"reply": "Done.", "questions": ["x')).toBe("Done.");
  });

  it("decodes JSON escapes and holds back an incomplete escape sequence", () => {
    expect(extractStreamingReply('{"reply":"Line 1\\nLine \\"2\\"')).toBe('Line 1\nLine "2"');
    expect(extractStreamingReply('{"reply":"Tab\\')).toBe("Tab");
    expect(extractStreamingReply('{"reply":"caf\\u00e9 \\u00')).toBe("café ");
  });

  it("finds the reply even when another field streams first", () => {
    expect(extractStreamingReply('{"confidence":0.8,"reply":"Hi')).toBe("Hi");
  });
});

describe("AG-01 input snapshot (adopted draft + bounded history)", () => {
  it("sends only adopted, non-empty canvas text and lists the missing sections", () => {
    const snapshot = buildAg01DraftSnapshot({
      ...EMPTY_PRD_CONTENT,
      title: "Pharmacy POS",
      goals: "Sell offline",
      deliverables: "   ",
    });
    expect(snapshot.title).toBe("Pharmacy POS");
    expect(snapshot.sections).toEqual({ goals: "Sell offline" });
    expect(snapshot.missing).toContain("deliverables");
    expect(snapshot.missing).not.toContain("goals");
  });

  it("keeps only the most recent answered turns, oldest first", () => {
    const turns = Array.from({ length: AG01_HISTORY_TURN_LIMIT + 3 }, (_, i) => ({
      message: `m${i}`,
      reply: `r${i}`,
    }));
    const history = buildAg01History(turns);
    expect(history).toHaveLength(AG01_HISTORY_TURN_LIMIT);
    expect(history[0]).toEqual({ client: "m3", scopescribe: "r3" });
    expect(history.at(-1)).toEqual({
      client: `m${AG01_HISTORY_TURN_LIMIT + 2}`,
      scopescribe: `r${AG01_HISTORY_TURN_LIMIT + 2}`,
    });
  });
});

describe("pending turn timeout", () => {
  it("treats a turn as overdue only after its job deadline plus grace", () => {
    const deadline = new Date("2026-12-21T10:00:00Z");
    expect(isTurnOverdue(deadline, new Date("2026-12-21T10:00:20Z"))).toBe(false);
    expect(isTurnOverdue(deadline, new Date("2026-12-21T10:01:00Z"))).toBe(true);
  });
});

describe("AG-01 conversational turn definition", () => {
  const def = AI_FUNCTION_DEFINITIONS["AG-01"]!;
  const input = {
    projectId: "prj_1",
    message: "I need a POS for 6 pharmacy branches",
    history: [],
    draft: { title: "POS", category: "", sections: {}, missing: ["goals"] },
  };
  const output = {
    reply: "Thanks. A few questions.",
    questions: ["Do branches lose internet?"],
    suggestions: [
      { section: "deliverables", text: "Android POS app", rationale: "You asked for a POS." },
    ],
    confidence: 0.8,
  };

  it("accepts a strict turn input and rejects unknown fields", () => {
    expect(def.inputSchema.safeParse(input).success).toBe(true);
    expect(def.inputSchema.safeParse({ ...input, accountId: "x" }).success).toBe(false);
    expect(def.inputSchema.safeParse({ ...input, message: "" }).success).toBe(false);
  });

  it("validates structured suggestions against the canvas text sections", () => {
    expect(def.outputSchema.safeParse(output).success).toBe(true);
    expect(
      def.outputSchema.safeParse({
        ...output,
        suggestions: [{ section: "budgetPaisa", text: "PKR 1", rationale: "r" }],
      }).success,
    ).toBe(false);
    expect(def.outputSchema.safeParse({ ...output, extra: true }).success).toBe(false);
    expect(def.confidenceOf(output)).toBe(0.8);
  });

  it("puts the reply first so it streams before the suggestions", () => {
    const shape = Object.keys((def.outputSchema as unknown as { shape: object }).shape);
    expect(shape[0]).toBe("reply");
  });

  it("builds a prompt from the adopted draft, the history and the new message", () => {
    const prompt = def.buildPrompt({
      ...input,
      history: [{ client: "Earlier question", scopescribe: "Earlier answer" }],
    });
    expect(prompt).toContain("I need a POS for 6 pharmacy branches");
    expect(prompt).toContain("Earlier answer");
    expect(prompt).toContain("deliverables");
  });
});
