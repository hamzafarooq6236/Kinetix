import { createGoogleGenerativeAI } from "@ai-sdk/google";
import {
  APICallError,
  NoObjectGeneratedError,
  Output,
  streamText,
  type LanguageModel,
} from "ai";
import type { z } from "zod";
import {
  type AiFailureKind,
  type UsageFigures,
  classifyProviderFailure,
  totalTokensFromUsage,
} from "@/server/rules/ai";
import { getEnv } from "./env";

/**
 * AI provider boundary (no `server-only`: imported by the BullMQ worker).
 * One implementation over the Vercel AI SDK: Gemini in the app, a mock language model in tests.
 * There is NO runtime offline fallback (Decision 5 / D4): without GEMINI_API_KEY the provider is null.
 */

export interface AiUsage {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
}

export interface AiGenerateRequest<O> {
  model: string;
  instructions: string;
  prompt: string;
  schema: z.ZodType<O>;
  abortSignal: AbortSignal;
  onToken?: (delta: string) => void | Promise<void>;
}

export interface AiGenerateResult<O> {
  output: O;
  usage: AiUsage;
  finishReason: string;
}

export interface AiProvider {
  readonly name: string;
  generate<O>(request: AiGenerateRequest<O>): Promise<AiGenerateResult<O>>;
}

export class AiProviderError extends Error {
  readonly kind: AiFailureKind;
  readonly statusCode?: number;
  readonly usage?: AiUsage;

  constructor(kind: AiFailureKind, message: string, opts: { statusCode?: number; usage?: AiUsage; cause?: unknown } = {}) {
    super(message, { cause: opts.cause });
    this.name = "AiProviderError";
    this.kind = kind;
    this.statusCode = opts.statusCode;
    this.usage = opts.usage;
  }
}

function toUsage(raw: UsageFigures | undefined): AiUsage {
  const inputTokens = raw?.inputTokens ?? 0;
  const outputTokens = raw?.outputTokens ?? 0;
  return { inputTokens, outputTokens, totalTokens: totalTokensFromUsage(raw ?? {}) };
}

function isAbortError(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.name === "AbortError" || error.name === "TimeoutError")
  );
}

function toProviderError(error: unknown, signal: AbortSignal): AiProviderError {
  if (error instanceof AiProviderError) return error;
  if (signal.aborted || isAbortError(error)) {
    return new AiProviderError("timeout", "AI call aborted (attempt timeout).", { cause: error });
  }
  if (NoObjectGeneratedError.isInstance(error)) {
    const kind = classifyProviderFailure({ noObject: true, finishReason: error.finishReason });
    return new AiProviderError(
      kind,
      kind === "safety_blocked" ? "AI declined the request (safety)." : "AI output failed schema validation.",
      { usage: toUsage(error.usage), cause: error },
    );
  }
  if (APICallError.isInstance(error)) {
    const kind = classifyProviderFailure({ statusCode: error.statusCode, isRetryable: error.isRetryable });
    return new AiProviderError(kind, `AI provider returned ${error.statusCode ?? "an error"}.`, {
      statusCode: error.statusCode,
      cause: error,
    });
  }
  return new AiProviderError("fatal", error instanceof Error ? error.message : "Unknown AI provider error.", {
    cause: error,
  });
}

/**
 * Builds a provider over any AI SDK language model factory, streaming text deltas through `onToken`
 * and validating the final object with `Output.object` + Zod. SDK retries are disabled: BullMQ owns retries.
 */
export function createLanguageModelProvider(
  name: string,
  resolveModel: (modelId: string) => LanguageModel,
): AiProvider {
  return {
    name,
    async generate<O>(request: AiGenerateRequest<O>): Promise<AiGenerateResult<O>> {
      const streamErrors: unknown[] = [];
      try {
        const result = streamText({
          model: resolveModel(request.model),
          instructions: request.instructions,
          prompt: request.prompt,
          output: Output.object({ schema: request.schema }),
          temperature: 0,
          maxRetries: 0,
          abortSignal: request.abortSignal,
          onError: ({ error }) => {
            streamErrors.push(error);
          },
        });
        for await (const delta of result.textStream) {
          if (request.onToken) await request.onToken(delta);
        }
        const output = (await result.output) as O;
        const usage = toUsage(await result.usage);
        const finishReason = await result.finishReason;
        return { output, usage, finishReason };
      } catch (error) {
        // Stream-level provider errors surface via onError; prefer them over the generic NoOutputGeneratedError.
        throw toProviderError(streamErrors[0] ?? error, request.abortSignal);
      }
    },
  };
}

export function createGeminiProvider(apiKey: string): AiProvider {
  const gemini = createGoogleGenerativeAI({ apiKey });
  return createLanguageModelProvider("gemini", (modelId) => gemini(modelId));
}

const globalForAi = globalThis as typeof globalThis & {
  __kinetixAiProviderOverride?: AiProvider | null;
  __kinetixAiProvider?: AiProvider;
};

/** Test-only seam: inject the controlled mock provider (pass null to clear). */
export function setAiProviderForTests(provider: AiProvider | null): void {
  globalForAi.__kinetixAiProviderOverride = provider;
}

/** Returns the configured provider, or null when AI is unavailable (no API key). */
export function resolveAiProvider(): AiProvider | null {
  if (globalForAi.__kinetixAiProviderOverride) return globalForAi.__kinetixAiProviderOverride;
  const apiKey = getEnv().GEMINI_API_KEY;
  if (!apiKey) return null;
  if (!globalForAi.__kinetixAiProvider) {
    globalForAi.__kinetixAiProvider = createGeminiProvider(apiKey);
  }
  return globalForAi.__kinetixAiProvider;
}
