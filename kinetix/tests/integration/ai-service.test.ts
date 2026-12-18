import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/server/infra/db";
import { makeAdmin, makeMember } from "../helpers";

const complete = vi.fn();
const waits: number[] = [];
vi.mock("@/server/infra/ai-provider", async (original) => ({
  ...(await original<typeof import("@/server/infra/ai-provider")>()),
  getProvider: () => ({ name: "test", embeddingModel: "test", complete, embed: vi.fn() }),
  wait: async (ms: number) => { waits.push(ms); },
}));
const { configureFunction, execute, monthlyUsage, setBudget } = await import("@/server/ai-service");
const { TransientAiError } = await import("@/server/infra/ai-provider");

const answer = (confidence: number) => ({ text: JSON.stringify({ specific: [true], gaps: [], confidence }), inputTokens: 100, outputTokens: 20 });
const ask = (accountId: string, text = "A user can sign in") => execute({ functionId: "CAP-01", accountId, input: { criteria: [text] } });
let accountId = "";
beforeEach(async () => { complete.mockReset(); waits.length = 0; accountId = (await makeMember("Client", {}, false)).id; });
afterEach(async () => { await db.aiBudget.update({ where: { id: 1 }, data: { monthlyTokens: 1_000_000 } }); });

describe("AI service", () => {
  it("ATC-45 records provenance, tokens and completion", async () => {
    complete.mockResolvedValue(answer(0.9));
    const r = await ask(accountId);
    expect(r.status).toBe("Completed");
    expect(await db.aiCall.findUnique({ where: { id: r.callId! } })).toMatchObject({ functionId: "CAP-01", configVersion: expect.any(Number), attempts: 1, inputTokens: 100, outputTokens: 20, provider: "test" });
  });
  it("ATC-46 retries a transient failure after 2 and 4 seconds, then fails without an output", async () => {
    complete.mockRejectedValue(new TransientAiError("503"));
    expect(await ask(accountId)).toMatchObject({ status: "Failed" });
    expect(complete).toHaveBeenCalledTimes(3);
    expect(waits).toEqual([2000, 4000]);
  });
  it("ATC-47 recovers when a later attempt succeeds", async () => {
    complete.mockRejectedValueOnce(new TransientAiError("429")).mockResolvedValue(answer(0.9));
    expect((await ask(accountId)).status).toBe("Completed");
  });
  it("ATC-48 never accepts malformed output", async () => {
    complete.mockResolvedValue({ text: "not json", inputTokens: 1, outputTokens: 1 });
    expect(await ask(accountId)).toMatchObject({ status: "Failed", error: expect.stringMatching(/unusable/) });
  });
  it("ATC-49 routes confidence below the threshold to a human", async () => {
    complete.mockResolvedValue(answer(0.74));
    expect((await ask(accountId)).status).toBe("NeedsHumanReview");
    complete.mockResolvedValue(answer(0.75));
    expect((await ask(accountId, "Another criterion")).status).toBe("Completed");
  });
  it("ATC-50 reuses a result for the same owner only", async () => {
    complete.mockResolvedValue(answer(0.9));
    await ask(accountId);
    await ask(accountId);
    expect(complete).toHaveBeenCalledTimes(1);
    await ask((await makeMember("Client", {}, false)).id);
    expect(complete).toHaveBeenCalledTimes(2);
  });
  it("ATC-51 allows ten new jobs in 15 minutes and refuses the eleventh", async () => {
    complete.mockResolvedValue(answer(0.9));
    for (let i = 0; i < 10; i++) expect((await ask(accountId, `Criterion ${i}`)).status).toBe("Completed");
    expect(await ask(accountId, "Criterion 11")).toMatchObject({ status: "Failed", error: expect.stringMatching(/10 AI requests/) });
    expect((await ask(accountId, "Criterion 0")).status).toBe("Completed");
  });
  it("ATC-52 runs at most two jobs at the same time for one user", async () => {
    let release = () => {};
    const gate = new Promise<void>((r) => { release = r; });
    complete.mockImplementation(async () => { await gate; return answer(0.9); });
    const jobs = [ask(accountId, "One"), ask(accountId, "Two"), ask(accountId, "Three")];
    const refused = await Promise.race(jobs);
    release();
    expect(refused).toMatchObject({ status: "Failed", error: expect.stringMatching(/already running/) });
    expect((await Promise.all(jobs)).filter((r) => r.status === "Completed")).toHaveLength(2);
  });
  it("ATC-53 holds new calls when the monthly budget is used", async () => {
    complete.mockResolvedValue(answer(0.9));
    await ask(accountId);
    const admin = await makeAdmin(), { used } = await monthlyUsage();
    await expect(setBudget(admin.id, used, " ")).rejects.toThrow(/reason/);
    await setBudget(admin.id, used, "Test ceiling");
    expect(await ask(accountId, "New work")).toMatchObject({ status: "Failed", error: expect.stringMatching(/budget/) });
    expect(complete).toHaveBeenCalledTimes(1);
  });
  it("ATC-54 versions configuration and leaves saved results unchanged", async () => {
    complete.mockResolvedValue(answer(0.9));
    const first = await ask(accountId), admin = await makeAdmin(), before = await db.aiFunction.findUniqueOrThrow({ where: { id: "CAP-01" } });
    await expect(configureFunction(admin.id, "CAP-01", { threshold: 1.1, model: "m", reason: "x" })).rejects.toThrow(/between/);
    await configureFunction(admin.id, "CAP-01", { threshold: 0.95, model: before.model, reason: "Stricter review" });
    expect((await ask(accountId)).status).toBe("NeedsHumanReview");
    expect(await db.aiCall.findUnique({ where: { id: first.callId! } })).toMatchObject({ configVersion: before.configVersion, status: "Completed" });
    await configureFunction(admin.id, "CAP-01", { threshold: before.threshold, model: before.model, reason: "Restore" });
  });
  it("ATC-55 rejects fields outside the approved input schema", async () => {
    await expect(execute({ functionId: "CAP-01", accountId, input: { criteria: [], password: "secret" } as never })).rejects.toThrow();
    expect(complete).not.toHaveBeenCalled();
  });
});
