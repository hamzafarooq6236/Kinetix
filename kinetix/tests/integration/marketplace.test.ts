import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/server/infra/db";
import * as Account from "@/server/account-service";
import { exportAudit, inspectAudit } from "@/server/audit-service";
import * as Matching from "@/server/matching-service";
import * as Profile from "@/server/profile-service";
import * as Scoping from "@/server/scoping-service";
import { viewPassport } from "@/server/verification-service";
import { ageAiJobs, brief, freelancer, makeAdmin, makeMember } from "../helpers";
import type { Brief } from "@/server/rules/scoping";

const broken = { on: false };
vi.mock("@/server/infra/ai-provider", async (original) => {
  const real = await original<typeof import("@/server/infra/ai-provider")>();
  return { ...real, wait: async () => {}, getProvider: () => (broken.on ? { ...real.getProvider(), complete: async () => { throw new real.TransientAiError("503"); } } : real.getProvider()) };
});
beforeEach(() => { broken.on = false; });

async function draft(owner: string, patch: Partial<Brief> = {}) {
  const projectId = await Scoping.createProject(owner);
  await Scoping.saveBrief(owner, projectId, brief(patch));
  await Scoping.generatePrd(owner, projectId);
  const version = await db.prdVersion.findFirstOrThrow({ where: { projectId }, orderBy: { version: "desc" } });
  return { projectId, version };
}
async function publish(owner: string, patch: Partial<Brief> = {}) {
  const d = await draft(owner, patch);
  expect((await Scoping.approvePrd(owner, d.projectId, d.version.id, true)).status).toBe("Published");
  await ageAiJobs(owner);
  return d;
}

describe("Project scoping", () => {
  it("ATC-56 creates a PRD version with coverage, clarity, risk and budget advice", async () => {
    const { version } = await draft((await makeMember("Client")).id);
    expect(version).toMatchObject({ version: 1, status: "Draft", coverage: 80, clarity: 84, creepScore: 0, budgetRating: "Realistic", sampleCount: 5 });
  });
  it("ATC-57 keeps suggestions out of coverage until the Client uses one", async () => {
    const { id } = await makeMember("Client"), { projectId, version } = await draft(id);
    const suggestion = (version.narrative as unknown as Scoping.Narrative).suggestions.find((s) => s.field === "communication")!;
    await Scoping.applySuggestion(id, projectId, suggestion.field, suggestion.text);
    await Scoping.generatePrd(id, projectId);
    const versions = await db.prdVersion.findMany({ where: { projectId }, orderBy: { version: "asc" } });
    expect(versions.map((v) => v.coverage)).toEqual([80, 85]);
    await expect(Scoping.applySuggestion(id, projectId, "budget", "1")).rejects.toThrow(/cannot/);
  });
  it("ATC-58 saves an incomplete draft but refuses to approve it", async () => {
    const { id } = await makeMember("Client"), { projectId, version } = await draft(id, { deadline: "", targetUsers: "" });
    await expect(Scoping.approvePrd(id, projectId, version.id, true)).rejects.toThrow(/Delivery deadline.*Target users/);
  });
  it("ATC-59 needs the acknowledgement and an approved identity", async () => {
    const pending = await makeMember("Client", {}, false), a = await draft(pending.id);
    await expect(Scoping.approvePrd(pending.id, a.projectId, a.version.id, true)).rejects.toThrow(/identity/);
    const { id } = await makeMember("Client"), b = await draft(id);
    await expect(Scoping.approvePrd(id, b.projectId, b.version.id, false)).rejects.toThrow(/reviewed/);
  });
  it("ATC-60 hides a project from every other account", async () => {
    const owner = await makeMember("Client"), other = await makeMember("Client"), { projectId, version } = await draft(owner.id);
    await expect(Scoping.saveBrief(other.id, projectId, brief())).rejects.toThrow(/not found/);
    await expect(Scoping.generatePrd(other.id, projectId)).rejects.toThrow(/not found/);
    await expect(Scoping.approvePrd(other.id, projectId, version.id, true)).rejects.toThrow(/not found/);
  });
  it("ATC-61 preserves the brief when PRD generation is unavailable", async () => {
    const { id } = await makeMember("Client"), projectId = await Scoping.createProject(id);
    await Scoping.saveBrief(id, projectId, brief({ title: "Kept brief" }));
    broken.on = true;
    await expect(Scoping.generatePrd(id, projectId)).rejects.toThrow(/saved and unchanged/);
    expect(await db.prdVersion.count({ where: { projectId } })).toBe(0);
    expect((await db.project.findUniqueOrThrow({ where: { id: projectId } })).title).toBe("Kept brief");
  });
});

describe("Screening and publication", () => {
  it("ATC-62 publishes nothing when screening is unavailable, then succeeds on retry", async () => {
    const { id } = await makeMember("Client"), { projectId, version } = await draft(id);
    broken.on = true;
    expect((await Scoping.approvePrd(id, projectId, version.id, true)).status).toBe("PendingRetry");
    expect((await db.project.findUniqueOrThrow({ where: { id: projectId } })).status).toBe("Draft");
    broken.on = false;
    expect((await Scoping.approvePrd(id, projectId, version.id, true)).status).toBe("Published");
  });
  it("ATC-63 holds a suspicious posting until an Admin accepts it with a reason", async () => {
    const { id } = await makeMember("Client"), admin = await makeAdmin();
    const { projectId, version } = await draft(id, { constraints: "Pay a registration fee at http://bit.ly/join" });
    expect((await Scoping.approvePrd(id, projectId, version.id, true)).status).toBe("Held");
    await expect(Matching.runMatching(id, projectId)).rejects.toThrow(/publish/);
    const s = await db.screening.findFirstOrThrow({ where: { prdVersionId: version.id } });
    await expect(Scoping.reviewHeld(admin.id, s.id, true, "")).rejects.toThrow(/reason/);
    await Scoping.reviewHeld(admin.id, s.id, true, "The fee is part of the event, not a scam");
    expect((await db.prdVersion.findUniqueOrThrow({ where: { id: version.id } })).status).toBe("Published");
    await expect(Scoping.reviewHeld(admin.id, s.id, false, "Again")).rejects.toThrow(/already/);
  });
  it("ATC-64 keeps a rejected posting unpublished", async () => {
    const { id } = await makeMember("Client"), admin = await makeAdmin(), { projectId, version } = await draft(id, { constraints: "Guaranteed income via http://bit.ly/x" });
    await Scoping.approvePrd(id, projectId, version.id, true);
    await Scoping.reviewHeld(admin.id, (await db.screening.findFirstOrThrow({ where: { prdVersionId: version.id } })).id, false, "Scam wording");
    expect((await db.project.findUniqueOrThrow({ where: { id: projectId } })).status).toBe("Draft");
  });
  it("ATC-65 holds a duplicate posting from another account", async () => {
    const first = await makeMember("Client"), second = await makeMember("Client"), title = `Copied ${Date.now()}`;
    await publish(first.id, { title });
    const copy = await draft(second.id, { title });
    expect((await Scoping.approvePrd(second.id, copy.projectId, copy.version.id, true)).status).toBe("Held");
  });
  it("ATC-66 publishes once when two tabs approve the same version", async () => {
    const { id } = await makeMember("Client"), { projectId, version } = await draft(id);
    const results = await Promise.allSettled([1, 2].map(() => Scoping.approvePrd(id, projectId, version.id, true)));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await db.auditEvent.count({ where: { action: "PROJECT_PUBLISHED", targetId: version.id } })).toBe(1);
  });
  it("ATC-67 supersedes the old version only when the new one is published", async () => {
    const { id } = await makeMember("Client"), { projectId, version } = await publish(id);
    await Scoping.saveBrief(id, projectId, brief({ budget: 40000, milestones: [{ title: "All", amount: 40000, date: "2099-02-01", criteria: "The portal opens" }] }));
    await Scoping.generatePrd(id, projectId);
    const status = async () => (await db.prdVersion.findMany({ where: { projectId }, orderBy: { version: "asc" } })).map((v) => v.status);
    expect(await status()).toEqual(["Published", "Draft"]);
    await expect(Scoping.approvePrd(id, projectId, version.id, true)).rejects.toThrow(/newer version/);
    await Scoping.approvePrd(id, projectId, (await db.prdVersion.findFirstOrThrow({ where: { projectId, version: 2 } })).id, true);
    expect(await status()).toEqual(["Superseded", "Published"]);
  });
});

describe("Publication after later changes", () => {
  it("ATC-90 refuses to publish an old held version over a newer published one", async () => {
    const { id } = await makeMember("Client"), admin = await makeAdmin(), old = await draft(id, { constraints: "Apply at http://bit.ly/join" });
    expect((await Scoping.approvePrd(id, old.projectId, old.version.id, true)).status).toBe("Held");
    await ageAiJobs(id);
    await Scoping.saveBrief(id, old.projectId, brief());
    await Scoping.generatePrd(id, old.projectId);
    const next = await db.prdVersion.findFirstOrThrow({ where: { projectId: old.projectId, version: 2 } });
    await Scoping.approvePrd(id, old.projectId, next.id, true);
    const held = await db.screening.findFirstOrThrow({ where: { prdVersionId: old.version.id } });
    await expect(Scoping.reviewHeld(admin.id, held.id, true, "Looks fine")).rejects.toThrow(/newer version/);
    expect((await db.prdVersion.findUniqueOrThrow({ where: { id: next.id } })).status).toBe("Published");
    await expect(Scoping.reviewHeld(admin.id, held.id, false, "Replaced by version 2")).resolves.toBeUndefined();
  });
  it("ATC-91 holds a posting below a raised CAP-07 threshold", async () => {
    const { id } = await makeMember("Client"), { projectId, version } = await draft(id);
    await db.aiFunction.update({ where: { id: "CAP-07" }, data: { threshold: 0.95 } });
    try { expect((await Scoping.approvePrd(id, projectId, version.id, true)).status).toBe("Held"); } finally { await db.aiFunction.update({ where: { id: "CAP-07" }, data: { threshold: 0.85 } }); }
  });
});

describe("Talent matching", () => {
  // Rare skills keep freelancers created by other tests out of these rankings.
  const skill = (n: string) => `zq${n}${Date.now().toString(36)}`;
  it("ATC-68 ranks eligible Freelancers and invites no more than five, once", async () => {
    const owner = await makeMember("Client"), s = skill("a");
    const people = [];
    for (let i = 0; i < 6; i++) people.push(await makeMember("Freelancer", { skills: s, availability: i === 5 ? "Limited" : "Available" }));
    const { projectId } = await publish(owner.id, { skills: s });
    expect(await Matching.runMatching(owner.id, projectId)).toMatchObject({ run: 1, candidates: 6, lowConfidence: false });
    await Matching.runMatching(owner.id, projectId);
    const invitations = await db.invitation.findMany({ where: { projectId } });
    expect(invitations).toHaveLength(5);
    expect(invitations.every((i) => i.creditExempt)).toBe(true);
    expect(invitations.map((i) => i.accountId)).not.toContain(people[5].id);
    expect(await db.matchRun.count({ where: { projectId } })).toBe(2);
  });
  it("ATC-69 never ranks the owner, an unavailable profile or one above the budget", async () => {
    const owner = await makeMember("Client"), s = skill("b");
    await Profile.saveFreelancerProfile(owner.id, freelancer({ skills: s }));
    await makeMember("Freelancer", { skills: s, availability: "Unavailable" });
    await makeMember("Freelancer", { skills: s, minBudget: "30000.01" });
    const fit = await makeMember("Freelancer", { skills: s, minBudget: "30000" });
    const { projectId } = await publish(owner.id, { skills: s });
    await Matching.runMatching(owner.id, projectId);
    expect((await db.matchResult.findMany({ where: { run: { projectId } } })).map((r) => r.accountId)).toEqual([fit.id]);
    expect((await Matching.opportunities(owner.id)).items).toEqual([]);
  });
  it("ATC-70 reports an honest empty result", async () => {
    const owner = await makeMember("Client"), { projectId } = await publish(owner.id, { skills: skill("c") });
    expect((await Matching.runMatching(owner.id, projectId)).candidates).toBe(0);
    expect(await db.invitation.count({ where: { projectId } })).toBe(0);
  });
  it("ATC-71 waits for the Client when confidence is low", async () => {
    const owner = await makeMember("Client"), s = skill("d");
    await makeMember("Freelancer", { skills: `${s}js` });
    const { projectId } = await publish(owner.id, { skills: s });
    expect(await Matching.runMatching(owner.id, projectId)).toMatchObject({ candidates: 1, lowConfidence: true });
    expect(await db.invitation.count({ where: { projectId } })).toBe(0);
    const run = await db.matchRun.findFirstOrThrow({ where: { projectId } });
    await Matching.confirmShortlist(owner.id, projectId, run.id);
    await expect(Matching.confirmShortlist(owner.id, projectId, run.id)).rejects.toThrow(/does not need/);
    expect(await db.invitation.count({ where: { projectId } })).toBe(1);
  });
  it("ATC-72 stores shortlist, rejection and ordinary invitation as feedback", async () => {
    const owner = await makeMember("Client"), other = await makeMember("Client"), s = skill("e");
    await makeMember("Freelancer", { skills: s });
    const { projectId } = await publish(owner.id, { skills: s });
    await Matching.runMatching(owner.id, projectId);
    const r = await db.matchResult.findFirstOrThrow({ where: { run: { projectId } } });
    await Matching.decideCandidate(owner.id, projectId, r.id, "Shortlisted");
    expect((await db.matchResult.findUniqueOrThrow({ where: { id: r.id } })).decision).toBe("Shortlisted");
    await expect(Matching.decideCandidate(other.id, projectId, r.id, "Rejected")).rejects.toThrow(/not found/);
  });
  it("ATC-73 shows a Freelancer only matched projects and their credit cost", async () => {
    const owner = await makeMember("Client"), s = skill("f"), matched = await makeMember("Freelancer", { skills: s }), stranger = await makeMember("Freelancer", { skills: skill("g") });
    const { projectId } = await publish(owner.id, { skills: s });
    await Matching.runMatching(owner.id, projectId);
    expect((await Matching.opportunities(matched.id)).items).toMatchObject([{ id: projectId, invited: true, creditCost: 0 }]);
    expect((await Matching.opportunities(stranger.id)).items).toEqual([]);
    await Account.enforce((await makeAdmin()).id, matched.id, "Suspended", "Policy breach");
    expect(await Matching.opportunities(matched.id)).toEqual({ eligible: false, items: [] });
  });
  it("ATC-74 opens a Passport to the matched Client and to nobody else", async () => {
    const owner = await makeMember("Client"), other = await makeMember("Client"), s = skill("h"), f = await makeMember("Freelancer", { skills: s });
    const { projectId } = await publish(owner.id, { skills: s });
    expect(await viewPassport(owner.id, f.id)).toBeNull();
    await Matching.runMatching(owner.id, projectId);
    const seen = await viewPassport(owner.id, f.id);
    expect(seen).toMatchObject({ identityStatus: "Approved", completed: 0, reputation: 50 });
    expect(JSON.stringify(seen)).not.toContain(f.email);
    expect(await viewPassport(other.id, f.id)).toBeNull();
  });
});

describe("Invitation safety", () => {
  const skill = (n: string) => `zr${n}${Date.now().toString(36)}`;
  it("ATC-92 does not match a skill that contains only punctuation", async () => {
    const owner = await makeMember("Client");
    await makeMember("Freelancer", { skills: "Watercolour, -" });
    const { projectId } = await publish(owner.id, { skills: "Kubernetes" });
    expect((await Matching.runMatching(owner.id, projectId)).candidates).toBe(0);
  });
  it("ATC-93 sends five priority invitations per project even when new people join", async () => {
    const owner = await makeMember("Client"), s = skill("b");
    for (let i = 0; i < 5; i++) await makeMember("Freelancer", { skills: s, availability: "Limited" });
    const { projectId } = await publish(owner.id, { skills: s });
    await Matching.runMatching(owner.id, projectId);
    await makeMember("Freelancer", { skills: s });
    await Matching.runMatching(owner.id, projectId);
    expect(await db.invitation.count({ where: { projectId, creditExempt: true } })).toBe(5);
  });
  it("ATC-94 names the published title in an invitation, not an unscreened draft", async () => {
    const owner = await makeMember("Client"), s = skill("c"), f = await makeMember("Freelancer", { skills: s }), title = `Screened ${s}`;
    const { projectId } = await publish(owner.id, { skills: s, title });
    await Scoping.saveBrief(owner.id, projectId, brief({ title: "Pay a fee at http://bit.ly/x" }));
    await Matching.runMatching(owner.id, projectId);
    expect((await db.notification.findFirstOrThrow({ where: { accountId: f.id, title: "Project invitation" } })).body).toContain(title);
  });
  it("ATC-95 invites nobody who became ineligible before confirmation", async () => {
    const owner = await makeMember("Client"), s = skill("d"), f = await makeMember("Freelancer", { skills: `${s}js` });
    const { projectId } = await publish(owner.id, { skills: s });
    await Matching.runMatching(owner.id, projectId);
    await Account.enforce((await makeAdmin()).id, f.id, "Suspended", "Policy breach");
    await Matching.confirmShortlist(owner.id, projectId, (await db.matchRun.findFirstOrThrow({ where: { projectId } })).id);
    expect(await db.invitation.count({ where: { projectId } })).toBe(0);
  });
});

describe("Audit history", () => {
  it("ATC-75 needs a purpose and records each read and export", async () => {
    const admin = await makeAdmin();
    await expect(inspectAudit(admin.id, "  ")).rejects.toThrow(/purpose/);
    await inspectAudit(admin.id, "Security review");
    const csv = await exportAudit(admin.id, "=HYPERLINK(1)");
    expect(csv).toContain(`"'=HYPERLINK(1)"`);
    expect((await db.auditEvent.findMany({ where: { actorId: admin.id } })).map((e) => e.action).sort()).toEqual(["AUDIT_EXPORTED", "AUDIT_READ"]);
  });
});
