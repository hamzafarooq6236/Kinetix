import "server-only";
import type { Prisma } from "@prisma/client";
import { functions, type FunctionId, type InputOf, type OutputOf } from "./ai-functions";
import { getProvider, TransientAiError, wait } from "./infra/ai-provider";
import { audit } from "./infra/audit";
import { sha256 } from "./infra/crypto";
import { db, lock } from "./infra/db";
import { UserError } from "./infra/errors";

const MINUTE = 60_000;
const JOBS_PER_WINDOW = 10, WINDOW = 15 * MINUTE, CONCURRENT = 2, DEADLINE = 120_000, ATTEMPT = 30_000;
const DELAYS = [0, 2_000, 4_000];

export type AiResult<F extends FunctionId> =
  | { status: "Completed" | "NeedsHumanReview"; callId: string; confidence: number; output: OutputOf<F> }
  | { status: "Failed"; callId: string | null; error: string };

const monthStart = () => { const d = new Date(); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)); };
export async function monthlyUsage() {
  const [sum, budget] = await Promise.all([
    db.aiCall.aggregate({ where: { startedAt: { gte: monthStart() } }, _sum: { inputTokens: true, outputTokens: true } }),
    db.aiBudget.findUnique({ where: { id: 1 } }),
  ]);
  return { used: (sum._sum.inputTokens ?? 0) + (sum._sum.outputTokens ?? 0), budget: budget?.monthlyTokens ?? 1_000_000 };
}

/** Runs one registered AI function with validation, cache, quota, budget, retry and provenance. Never throws for an AI failure. */
export async function execute<F extends FunctionId>(request: { functionId: F; accountId: string; input: InputOf<F> }): Promise<AiResult<F>> {
  const { functionId, accountId } = request;
  const definition = functions[functionId];
  const input = definition.input.parse(request.input) as never;
  const config = await db.aiFunction.findUniqueOrThrow({ where: { id: functionId } });
  const provider = getProvider();
  // AG-02 compares vectors, so it runs on the embedding model and not on the registry's text model.
  const model = functionId === "AG-02" ? provider.embeddingModel : config.model;
  const cacheKey = sha256(JSON.stringify([accountId, functionId, config.configVersion, model, provider.name, input]));
  const base = { functionId, accountId, configVersion: config.configVersion, cacheKey, provider: provider.name, model, threshold: config.threshold };

  const cached = await db.aiCall.findFirst({ where: { cacheKey, cacheHit: false, status: { in: ["Completed", "NeedsHumanReview"] } }, orderBy: { startedAt: "desc" } });
  if (cached) {
    const hit = await db.aiCall.create({ data: { ...base, cacheHit: true, status: cached.status, confidence: cached.confidence, output: cached.output as Prisma.InputJsonValue, finishedAt: new Date() } });
    return { status: cached.status as "Completed", callId: hit.id, confidence: cached.confidence!, output: cached.output as OutputOf<F> };
  }

  const refused = async (error: string): Promise<AiResult<F>> => {
    await audit(db, { actorId: accountId, action: "AI_JOB_REFUSED", targetType: "AiFunction", targetId: functionId, outcome: "Refused", reason: error });
    return { status: "Failed", callId: null, error };
  };
  const usage = await monthlyUsage();
  if (usage.used >= usage.budget) return refused("The monthly AI budget is used up. An administrator must raise it before new AI work can run.");

  const started = Date.now();
  const slot = await db.$transaction(async (tx) => {
    await lock(tx, `ai:${accountId}`);
    const recent = await tx.aiCall.findMany({ where: { accountId, cacheHit: false, startedAt: { gt: new Date(started - WINDOW) } }, orderBy: { startedAt: "asc" }, select: { startedAt: true, status: true } });
    if (recent.length >= JOBS_PER_WINDOW) return `You have reached 10 AI requests in 15 minutes. Try again in ${Math.ceil((+recent[0].startedAt + WINDOW - started) / MINUTE)} minutes.`;
    if (recent.filter((c) => c.status === "Running" && +c.startedAt > started - DEADLINE).length >= CONCURRENT) return "Two AI requests are already running. Wait for one to finish.";
    return tx.aiCall.create({ data: base });
  });
  if (typeof slot === "string") return refused(slot);

  let attempts = 0, inputTokens = 0, outputTokens = 0, error = "The AI service did not respond.";
  let result: { status: "Completed" | "NeedsHumanReview"; output: OutputOf<F>; confidence: number } | null = null;
  while (attempts < DELAYS.length && !result) {
    const remaining = DEADLINE - (Date.now() - started) - DELAYS[attempts];
    if (remaining <= 0) break;
    if (DELAYS[attempts]) await wait(DELAYS[attempts]);
    attempts++;
    try {
      const run = await definition.run(input, { provider, model, signal: AbortSignal.timeout(Math.min(ATTEMPT, remaining)) });
      inputTokens += run.inputTokens; outputTokens += run.outputTokens;
      const parsed = definition.output.safeParse(run.output);
      if (!parsed.success) { error = "The AI service returned an unusable answer."; continue; }
      const confidence = parsed.data.confidence;
      result = { status: confidence < config.threshold ? "NeedsHumanReview" : "Completed", output: parsed.data as OutputOf<F>, confidence };
    } catch (e) {
      error = "The AI service is unavailable.";
      if (!(e instanceof TransientAiError)) { console.error(`AI ${functionId} failed`, e); break; }
    }
  }
  const cost = (inputTokens * Number(process.env.AI_PRICE_INPUT ?? 0) + outputTokens * Number(process.env.AI_PRICE_OUTPUT ?? 0)) / 1e6;
  await db.$transaction([
    db.aiCall.update({ where: { id: slot.id }, data: {
      attempts, inputTokens, outputTokens, costUsd: cost, finishedAt: new Date(), status: result?.status ?? "Failed",
      ...(result ? { confidence: result.confidence, output: result.output as Prisma.InputJsonValue } : { error }),
    } }),
    audit(db, { actorId: accountId, action: "AI_CALL", targetType: "AiCall", targetId: slot.id, outcome: result?.status ?? "Failed", detail: { functionId, configVersion: config.configVersion, provider: provider.name, attempts } }),
  ]);
  return result ? { ...result, callId: slot.id } : { status: "Failed", callId: slot.id, error };
}

export const recordHumanOutcome = (tx: Prisma.TransactionClient, callId: string, humanOutcome: string) => tx.aiCall.updateMany({ where: { id: callId }, data: { humanOutcome } });

export async function configureFunction(adminId: string, functionId: string, change: { threshold: number; model: string; reason: string }) {
  const reason = change.reason.trim(), model = change.model.trim();
  if (!reason) throw new UserError("Enter a reason for the change.");
  if (!(change.threshold >= 0 && change.threshold <= 1)) throw new UserError("The threshold must be between 0 and 1.");
  if (!model) throw new UserError("Enter a model name.");
  await db.$transaction(async (tx) => {
    const f = await tx.aiFunction.update({ where: { id: functionId }, data: { threshold: change.threshold, model, configVersion: { increment: 1 } } });
    await tx.aiConfigVersion.create({ data: { functionId, version: f.configVersion, threshold: f.threshold, model, reason, actorId: adminId } });
    await audit(tx, { actorId: adminId, action: "AI_CONFIG_CHANGED", targetType: "AiFunction", targetId: functionId, reason, detail: { version: f.configVersion, threshold: f.threshold, model } });
  });
}

export async function setBudget(adminId: string, monthlyTokens: number, reason: string) {
  if (!Number.isInteger(monthlyTokens) || monthlyTokens < 0 || monthlyTokens > 2_000_000_000) throw new UserError("Enter a whole number of tokens.");
  if (!reason.trim()) throw new UserError("Enter a reason for the change.");
  await db.$transaction([
    db.aiBudget.upsert({ where: { id: 1 }, create: { monthlyTokens }, update: { monthlyTokens } }),
    audit(db, { actorId: adminId, action: "AI_BUDGET_CHANGED", targetType: "AiBudget", targetId: "1", reason: reason.trim(), detail: { monthlyTokens } }),
  ]);
}

/** Usage per function: technical success is schema-valid completion, not human agreement. */
export async function usageReport() {
  const rows = await db.aiCall.groupBy({ by: ["functionId", "status", "cacheHit"], _count: true, _avg: { confidence: true }, _sum: { inputTokens: true, outputTokens: true, costUsd: true } });
  return (await db.aiFunction.findMany({ orderBy: { id: "asc" } })).map((f) => {
    const own = rows.filter((r) => r.functionId === f.id), jobs = own.filter((r) => !r.cacheHit);
    const count = (list: typeof own) => list.reduce((s, r) => s + r._count, 0);
    const ok = jobs.filter((r) => r.status === "Completed" || r.status === "NeedsHumanReview");
    return { ...f, jobs: count(jobs), succeeded: count(ok), interventions: count(jobs.filter((r) => r.status === "NeedsHumanReview")), cacheHits: count(own.filter((r) => r.cacheHit)),
      tokens: jobs.reduce((s, r) => s + (r._sum.inputTokens ?? 0) + (r._sum.outputTokens ?? 0), 0), cost: jobs.reduce((s, r) => s + Number(r._sum.costUsd ?? 0), 0),
      confidence: count(ok) ? ok.reduce((s, r) => s + (r._avg.confidence ?? 0) * r._count, 0) / count(ok) : null };
  });
}
