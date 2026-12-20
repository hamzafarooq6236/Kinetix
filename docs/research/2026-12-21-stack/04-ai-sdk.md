# 04 — Vercel AI SDK `ai@7.1.15` + `@ai-sdk/google@4.0.146`

Sources: package d.ts + bundled docs (`node_modules/ai/docs/**`, `node_modules/@ai-sdk/google/docs/15-google.mdx`), provider source, aistudio.google.com/docs/deprecations (fetched 2026-12-21).

## API names in v7 (confirmed from d.ts)
- `generateText` / `streamText` with **`output: Output.object({ schema })`** is the structured-output API.
- `generateObject` / `streamObject` still exported but **`@deprecated`** ("Use `generateText`/`streamText` with an `output` setting instead"). Don't use in new code.
- `Output.object | Output.array({ element, minItems, maxItems }) | Output.choice({ options }) | Output.json() | Output.text()`.
- `system` prompt param is **deprecated → use `instructions`** (string | SystemModelMessage | array). System messages inside `messages` are rejected unless `allowSystemInMessages: true`.
- `stepCountIs` → renamed `isStepCount` (old alias still exported).
- `result.totalUsage` deprecated → `result.usage`. `streamText` `fullStream` deprecated → `stream`; `result.response`/`providerMetadata` deprecated → `result.finalStep.*`.
- **Never pass a bare string model id** (`'google/gemini-...'`) — strings route through Vercel AI Gateway. Always pass a provider instance: `google('gemini-...')`.

## Provider
```ts
import { createGoogleGenerativeAI, google } from '@ai-sdk/google'; // createGoogleGenerativeAI === createGoogle (alias)
const gemini = createGoogleGenerativeAI({ apiKey: process.env.GOOGLE_GENERATIVE_AI_API_KEY }); // default env var name
// options: apiKey (string | Promise | fn), baseURL (default https://generativelanguage.googleapis.com/v1beta), headers, fetch
```

## Structured scoring call (temperature 0, no SDK retries, abort/timeout)
```ts
import { generateText, Output, NoObjectGeneratedError, NoOutputGeneratedError, APICallError, RetryError } from 'ai';
import { z } from 'zod'; // Zod 4 supported (peer zod ^3.25.76 || ^4.1.8)

const res = await generateText({
  model: gemini(config.model),                 // e.g. 'gemini-3.5-flash-lite'
  instructions: config.prompt,
  prompt: prdText,
  output: Output.object({ schema: ClarityVerdictSchema }),
  temperature: 0,
  maxRetries: 0,                               // default 2 — BullMQ owns retries
  abortSignal: signal,                         // BullMQ processor's 3rd arg
  timeout: { totalMs: 30_000 },                // or number; also stepMs/firstChunkMs/chunkMs/toolMs
  providerOptions: { google: { thinkingConfig: { thinkingBudget: 0 } } }, // optional: 2.5-family; 3.x uses thinkingLevel: 'minimal'|'low'|'medium'|'high'|'xhigh'
});
const verdict = res.output;          // getter; throws NoOutputGeneratedError if final step didn't 'stop'
res.usage;  // LanguageModelUsage
res.finishReason; // 'stop'|'length'|'content-filter'|'tool-calls'|'error'|'other'
```
- `NoObjectGeneratedError` (parse/validation failure) has `.text`, `.response`, `.usage`, `.cause`; test with `NoObjectGeneratedError.isInstance(e)`.
- `APICallError` (`.statusCode`, `.isRetryable`, `.responseBody`), `RetryError` (only when maxRetries>0), `TypeValidationError`.
- Zod `.describe()` text is sent to the model as property descriptions. Gemini supports a JSON-Schema subset; huge/deeply nested schemas → generic 400 "Request contains an invalid argument." Keep schemas flat. `providerOptions.google.structuredOutputs: false` disables provider-enforced schema.

## Usage fields (`LanguageModelUsage`)
```ts
{ inputTokens: number|undefined,
  inputTokenDetails: { noCacheTokens, cacheReadTokens, cacheWriteTokens },
  outputTokens: number|undefined,
  outputTokenDetails: { textTokens, reasoningTokens },
  totalTokens: number|undefined,
  raw?: JSONObject }
```
Embeddings: `EmbeddingModelUsage = { tokens: number }`. Budget accounting: use `totalTokens ?? (inputTokens??0)+(outputTokens??0)`; Gemini thinking tokens appear in `reasoningTokens` and are billed.

## Streaming (AG-01 token chunks)
```ts
const result = streamText({ model, instructions, messages, maxRetries: 0, abortSignal: signal,
  onError({ error }) { /* errors become stream parts, not throws */ } });
for await (const delta of result.textStream) publish(jobId, { type: 'token', delta });
const usage = await result.usage; const finish = await result.finishReason;
```
- Structured streaming: `streamText({ output: Output.object(...) })` → `partialOutputStream` (unvalidated partials), `elementStream` (for `Output.array`, each element validated), `await result.output`.

## Safety blocks (Gemini)
- Provider maps Gemini `finishReason` `SAFETY | BLOCKLIST | PROHIBITED_CONTENT | SPII | RECITATION | IMAGE_SAFETY` → unified **`'content-filter'`**; `MALFORMED_FUNCTION_CALL` → `'error'`; `MAX_TOKENS` → `'length'`.
- Prompt-level block (no candidate, `promptFeedback.blockReason`) → also surfaces via raw finish reason = blockReason. `res.rawFinishReason` has the Gemini string.
- Details in provider metadata: `res.finalStep.providerMetadata?.google?.promptFeedback` and `.safetyRatings` (array of `{category, probability, probabilityScore?, severity?, blocked?}`).
- With `Output.object`, a content-filtered response usually yields `NoObjectGeneratedError`/`NoOutputGeneratedError` — check `finishReason === 'content-filter'` (on the error's `.finishReason` if present, else catch → classify) and map to an honest "AI declined (safety)" state, not retry. UNVERIFIED exact error type for blocked structured calls — cover with a mock test.
- Configure via `providerOptions.google.safetySettings: [{ category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_ONLY_HIGH' }, ...]` or `threshold` default.

## Embeddings (gemini-embedding-001, 1536-d)
```ts
import { embed, embedMany } from 'ai';
import type { GoogleEmbeddingModelOptions } from '@ai-sdk/google';
const { embeddings, usage } = await embedMany({
  model: gemini.embedding('gemini-embedding-001'),
  values: skillTexts,
  maxRetries: 0, abortSignal: signal,
  // maxParallelCalls?: number
  providerOptions: { google: { outputDimensionality: 1536, taskType: 'SEMANTIC_SIMILARITY' } satisfies GoogleEmbeddingModelOptions },
});
const unit = (v: number[]) => { const n = Math.hypot(...v); return v.map(x => x / n); }; // L2-normalise (only 3072-d is pre-normalised)
```
- `embed()` uses `:embedContent`; `embedMany()` uses `:batchEmbedContents` (auto-chunked by `maxEmbeddingsPerCall`).
- taskType values: `SEMANTIC_SIMILARITY, CLASSIFICATION, CLUSTERING, RETRIEVAL_DOCUMENT, RETRIEVAL_QUERY, QUESTION_ANSWERING, FACT_VERIFICATION, CODE_RETRIEVAL_QUERY`. For PRD↔profile retrieval consider `RETRIEVAL_DOCUMENT` (stored) / `RETRIEVAL_QUERY` (query); skills: `SEMANTIC_SIMILARITY` per spec.
- `outputDimensionality` truncates from the end (Matryoshka) → must re-normalise.
- `cosineSimilarity(a, b)` helper exported from `ai`.
- Factory name: `gemini.embedding(id)` (docs); older `textEmbeddingModel` — don't rely on it.

## Test helpers (`ai/test`)
- `MockLanguageModelV4`, `MockEmbeddingModelV4`, `mockId`, `mockValues`; `simulateReadableStream` from `ai`. (V3 mocks from v5/v6 are gone — use V4.)
```ts
import { MockLanguageModelV4, MockEmbeddingModelV4 } from 'ai/test';
const usage = { inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined },
                outputTokens: { total: 20, text: 20, reasoning: undefined } };
const model = new MockLanguageModelV4({
  doGenerate: async () => ({ content: [{ type: 'text', text: '{"score":80}' }],
    finishReason: { unified: 'stop', raw: undefined }, usage, warnings: [] }),
  // doStream: async () => ({ stream: simulateReadableStream({ chunks: [
  //   { type: 'text-start', id: 't' }, { type: 'text-delta', id: 't', delta: 'Hi' }, { type: 'text-end', id: 't' },
  //   { type: 'finish', finishReason: { unified: 'stop', raw: undefined }, logprobs: undefined, usage } ] }) }),
});
const emb = new MockEmbeddingModelV4({ doEmbed: async ({ values }) => ({ embeddings: values.map(() => vec1536), usage: { tokens: 1 }, warnings: [] }) });
```
(Spec-level `finishReason` in mocks is an object `{ unified, raw }`; usage is the nested V4 shape. `EmbeddingModelV4Result` (confirmed, `@ai-sdk/provider` 4.0.43) = `{ embeddings: number[][]; usage?: { tokens }; providerMetadata?; response?; warnings: [] }`.) For safety tests: `finishReason: { unified: 'content-filter', raw: 'SAFETY' }`.

## Gemini model IDs (as of 2026-12-21, Google deprecations page)
| Model | Status |
|---|---|
| `gemini-2.5-flash` | **Deprecated; shutdown date 2026-12-01 (passed)** — requests auto-route to `gemini-3.5-flash-lite`. Spec default for AG-01 must change. |
| `gemini-2.5-flash-lite` | Available "until further notice", but **access requires prior Gemini 2.5 usage** (new API keys/projects may be refused). |
| `gemini-2.5-pro` | shutdown 2026-12-01 → routes to `gemini-3.8-flash` |
| `gemini-3.8-flash` | **current stable Flash** (2026-09-02), no shutdown |
| `gemini-3.6-flash` | stable Flash (2026-07-21), no shutdown |
| `gemini-3.5-flash-lite` | **current stable Flash-Lite** (2026-07-21), no shutdown |
| `gemini-3.1-flash-lite` | stable, shutdown 2027-05-07 |
| `gemini-flash-latest` / `gemini-flash-lite-latest` | moving aliases (in provider catalog; avoid for reproducibility) |
| `gemini-embedding-001` | GA, shutdown 2028-05-14 (successor `gemini-embedding-2`, default 3072-d, multimodal) — OK for spec |
Recommended config defaults: AG-01 → `gemini-3.8-flash` (or `gemini-3.6-flash`); CAP-01/02/03/07 → `gemini-3.5-flash-lite`. These are configuration (AiConfigVersion), record the substitution in the deviation log. Gemini 3.x thinking: use `thinkingConfig.thinkingLevel` (`'minimal'` for scoring), not `thinkingBudget`.
