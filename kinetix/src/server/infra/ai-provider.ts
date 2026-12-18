import { createHash } from "node:crypto";

export class TransientAiError extends Error {}
export type Completion = { text: string; inputTokens: number; outputTokens: number };
export type AiProvider = {
  name: string;
  embeddingModel: string;
  complete(r: { model: string; system: string; input: unknown; offline: () => unknown; signal: AbortSignal }): Promise<Completion>;
  embed(texts: string[], signal: AbortSignal): Promise<{ vectors: number[][]; inputTokens: number }>;
};

export const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function post(path: string, body: unknown, signal: AbortSignal) {
  let response: Response;
  try {
    response = await fetch(`${process.env.AI_BASE_URL ?? "https://api.openai.com/v1"}${path}`, {
      method: "POST", signal, body: JSON.stringify(body),
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.AI_API_KEY}` },
    });
  } catch (e) {
    throw new TransientAiError(e instanceof Error ? e.name : "Network error");
  }
  if (response.status === 429 || response.status >= 500) throw new TransientAiError(`Provider returned ${response.status}`);
  if (!response.ok) throw new Error(`Provider returned ${response.status}`);
  return response.json();
}

const remote: AiProvider = {
  name: "openai-compatible",
  embeddingModel: process.env.AI_EMBEDDING_MODEL ?? "text-embedding-3-small",
  async complete({ model, system, input, signal }) {
    const r = await post("/chat/completions", {
      model, temperature: 0, response_format: { type: "json_object" },
      messages: [{ role: "system", content: system }, { role: "user", content: JSON.stringify(input) }],
    }, signal);
    return { text: r.choices?.[0]?.message?.content ?? "", inputTokens: r.usage?.prompt_tokens ?? 0, outputTokens: r.usage?.completion_tokens ?? 0 };
  },
  async embed(texts, signal) {
    const r = await post("/embeddings", { model: this.embeddingModel, input: texts }, signal);
    return { vectors: r.data.map((d: { embedding: number[] }) => d.embedding), inputTokens: r.usage?.prompt_tokens ?? 0 };
  },
};

/** Hashes words and their trigrams into a fixed vector, so related spellings such as "react" and "reactjs" stay close. */
export function hashEmbedding(text: string, size = 512) {
  const v = new Array<number>(size).fill(0);
  const add = (token: string, weight: number) => { v[createHash("md5").update(token).digest().readUInt32LE(0) % size] += weight; };
  for (const word of text.toLowerCase().match(/[\p{L}\p{N}+#.]+/gu) ?? []) {
    add(word, 1);
    const padded = `^${word}$`;
    for (let i = 0; i + 3 <= padded.length; i++) add(padded.slice(i, i + 3), 0.6);
  }
  return v;
}

const offline: AiProvider = {
  name: "offline-rules",
  embeddingModel: "offline-hash-512",
  complete: async (r) => ({ text: JSON.stringify(r.offline()), inputTokens: 0, outputTokens: 0 }),
  embed: async (texts) => ({ vectors: texts.map((t) => hashEmbedding(t)), inputTokens: 0 }),
};

export const getProvider = (): AiProvider => (process.env.AI_API_KEY ? remote : offline);
