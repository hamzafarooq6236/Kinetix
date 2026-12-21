import { createHash } from "node:crypto";
import { APICallError, simulateReadableStream } from "ai";
import { MockEmbeddingModelV4, MockLanguageModelV4 } from "ai/test";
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

export type MockEmbedStep =
  | { kind: "ok"; gate?: Promise<void> }
  | { kind: "status"; statusCode: number }
  | { kind: "dimensions"; dimensions: number };

export interface MockEmbedCall {
  model: string;
  values: string[];
  taskType: unknown;
  outputDimensionality: unknown;
}

export interface MockAiProviderOptions {
  /** Behaviour of each successive embedding call; the last step repeats (default: always ok). */
  embedScript?: MockEmbedStep[];
}

export interface MockAiProvider {
  provider: AiProvider;
  calls: MockAiCall[];
  embedCalls: MockEmbedCall[];
  readonly active: number;
  readonly maxConcurrent: number;
}

const MOCK_EMBEDDING_SCALE = 3;

function tokenize(text: string): string[] {
  return text.toLowerCase().split(/[^\p{L}\p{N}+#.]+/u).filter(Boolean);
}

/**
 * Deterministic mock embedding: a signed hashed bag of words (each token adds ±1 to 4 dims), so
 * texts sharing words are measurably similar and identical texts are identical. Deliberately NOT
 * unit length (scaled ×3) so tests prove the pipeline L2-normalises before storage.
 */
export function mockEmbeddingVector(text: string, dimensions = 1536): number[] {
  const vector = new Array<number>(dimensions).fill(0);
  const tokens = tokenize(text);
  for (const token of tokens.length ? tokens : ["<empty>"]) {
    const digest = createHash("sha256").update(token).digest();
    for (let k = 0; k < 4; k += 1) {
      const index = digest.readUInt32BE(k * 4) % dimensions;
      vector[index] = (vector[index] as number) + ((digest[16 + k] as number) % 2 === 0 ? 1 : -1) * MOCK_EMBEDDING_SCALE;
    }
  }
  return vector;
}

/** Tokens reported per value: one per word (minimum 1). */
export function mockEmbeddingTokens(values: readonly string[]): number {
  return values.reduce((sum, v) => sum + Math.max(1, tokenize(v).length), 0);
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
export function createMockAiProvider(
  script: MockAiStep[] = [{ kind: "hang" }],
  options: MockAiProviderOptions = {},
): MockAiProvider {
  const calls: MockAiCall[] = [];
  const embedCalls: MockEmbedCall[] = [];
  const embedScript = options.embedScript ?? [{ kind: "ok" }];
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

  const embeddingModelFor = (modelId: string) =>
    new MockEmbeddingModelV4({
      modelId,
      maxEmbeddingsPerCall: 100,
      doEmbed: async ({ values, providerOptions }) => {
        const google = (providerOptions?.google ?? {}) as Record<string, unknown>;
        const step = embedScript[Math.min(embedCalls.length, embedScript.length - 1)];
        embedCalls.push({
          model: modelId,
          values: [...values],
          taskType: google.taskType,
          outputDimensionality: google.outputDimensionality,
        });
        const dimensions =
          typeof google.outputDimensionality === "number" ? google.outputDimensionality : 1536;
        if (step?.kind === "status") {
          throw new APICallError({
            message: `HTTP ${step.statusCode}`,
            url: "mock://gemini-embedding",
            requestBodyValues: {},
            statusCode: step.statusCode,
            isRetryable: step.statusCode === 429 || step.statusCode >= 500,
          });
        }
        if (step?.kind === "ok" && step.gate) await step.gate;
        const size = step?.kind === "dimensions" ? step.dimensions : dimensions;
        return {
          embeddings: values.map((value) => mockEmbeddingVector(value, size)),
          usage: { tokens: mockEmbeddingTokens(values) },
          warnings: [],
        };
      },
    });

  return {
    provider: createLanguageModelProvider("mock", modelFor, embeddingModelFor),
    calls,
    embedCalls,
    get active() {
      return active;
    },
    get maxConcurrent() {
      return maxConcurrent;
    },
  };
}
