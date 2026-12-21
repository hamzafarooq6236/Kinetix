import { APICallError, simulateReadableStream } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { type AiProvider, createLanguageModelProvider } from "@/server/infra/ai-provider";

/**
 * Controlled test-only AI provider: a scripted AI SDK mock language model driven through the SAME
 * `createLanguageModelProvider` code path Gemini uses, so error classification is exercised for real.
 * Never calls the Gemini API.
 */

export type MockAiStep =
  | { kind: "ok"; output: Record<string, unknown>; gate?: Promise<void> }
  | { kind: "status"; statusCode: number }
  | { kind: "schema" }
  | { kind: "safety" }
  | { kind: "hang" };

export interface MockAiCall {
  startedAt: number;
  model: string;
  aborted: boolean;
}

export interface MockAiProvider {
  provider: AiProvider;
  calls: MockAiCall[];
  readonly active: number;
  readonly maxConcurrent: number;
}

const USAGE = {
  inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 20, text: 20, reasoning: undefined },
};

function textStream(chunks: string[], finish: "stop" | "content-filter", raw?: string) {
  return simulateReadableStream({
    chunks: [
      { type: "text-start", id: "t" },
      ...chunks.map((delta) => ({ type: "text-delta", id: "t", delta })),
      { type: "text-end", id: "t" },
      { type: "finish", finishReason: { unified: finish, raw }, logprobs: undefined, usage: USAGE },
    ],
  });
}

function splitIntoChunks(text: string, parts = 3): string[] {
  const size = Math.ceil(text.length / parts);
  const out: string[] = [];
  for (let i = 0; i < text.length; i += size) out.push(text.slice(i, i + size));
  return out;
}

/** `script` supplies the behaviour of each successive call; the last step repeats when exhausted. */
export function createMockAiProvider(script: MockAiStep[]): MockAiProvider {
  const calls: MockAiCall[] = [];
  let active = 0;
  let maxConcurrent = 0;

  const modelFor = (modelId: string) =>
    new MockLanguageModelV4({
      doStream: async ({ abortSignal }) => {
        const call: MockAiCall = { startedAt: Date.now(), model: modelId, aborted: false };
        const step = script[Math.min(calls.length, script.length - 1)];
        calls.push(call);
        abortSignal?.addEventListener("abort", () => {
          call.aborted = true;
        });
        active += 1;
        maxConcurrent = Math.max(maxConcurrent, active);
        try {
          switch (step?.kind) {
            case "ok": {
              if (step.gate) await step.gate;
              return { stream: textStream(splitIntoChunks(JSON.stringify(step.output)), "stop") } as never;
            }
            case "status":
              throw new APICallError({
                message: `HTTP ${step.statusCode}`,
                url: "mock://gemini",
                requestBodyValues: {},
                statusCode: step.statusCode,
                isRetryable: step.statusCode === 429 || step.statusCode >= 500,
              });
            case "schema":
              return { stream: textStream(['{"summary":', '"missing fields"}'], "stop") } as never;
            case "safety":
              return { stream: textStream([], "content-filter", "SAFETY") } as never;
            case "hang":
            default:
              return await new Promise<never>((_, reject) => {
                abortSignal?.addEventListener("abort", () =>
                  reject(abortSignal.reason ?? new DOMException("Aborted", "AbortError")),
                );
              });
          }
        } finally {
          active -= 1;
        }
      },
    });

  return {
    provider: createLanguageModelProvider("mock", modelFor),
    calls,
    get active() {
      return active;
    },
    get maxConcurrent() {
      return maxConcurrent;
    },
  };
}
