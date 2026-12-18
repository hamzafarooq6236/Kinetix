import { describe, expect, it } from "vitest";
import { checkPassword, normalizeEmail } from "@/server/rules/account";
import { badgeFor, competencyPoints, reputationScore } from "@/server/rules/reputation";
import { cosine, isEligible, rank, type Candidate } from "@/server/rules/matching";
import { ruleSignals, screeningOutcome } from "@/server/rules/screening";
import { budgetRating, checklist, clarityScore, creepRisk, emptyBrief, gate, type Brief } from "@/server/rules/scoping";
import { capGrant } from "@/server/rules/credits";

const today = new Date("2026-12-15T00:00:00Z");
export const fullBrief: Brief = {
  ...emptyBrief,
  title: "Campus Society Event Portal",
  category: "Software development",
  goals: "Help society coordinators publish events and manage registrations.",
  budget: 30000,
  deadline: "2027-02-17",
  deliverables: "Responsive web portal\nSource package\nHandover guide",
  skills: "React, Next.js, PostgreSQL",
  revisions: 2,
  exclusions: "Native mobile apps",
  constraints: "English interface with keyboard access",
  targetUsers: "Society coordinators and students",
  successCriteria: "A coordinator publishes an event and exports its attendance.",
  technical: "Next.js",
  references: "None",
  milestones: [
    { title: "Interface review", amount: 10000, date: "2027-01-10", criteria: "Every listed screen is shown in the review build" },
    { title: "Core portal", amount: 20000, date: "2027-02-10", criteria: "A student can register once per event" },
  ],
};

describe("Account rules", () => {
  it.each([[14, false], [15, true], [128, true], [129, false]])("ATC-01 password of %i characters is accepted: %s", (n, ok) => {
    expect(checkPassword("x9 ".repeat(50).slice(0, n)) === null).toBe(ok);
  });
  it("ATC-02 rejects a known compromised password", () => {
    expect(checkPassword("passwordpassword")).toMatch(/compromised/);
  });
  it("ATC-03 normalizes email so one person has one account", () => {
    expect(normalizeEmail("  Areeba@Example.TEST ")).toBe("areeba@example.test");
  });
});

describe("Reputation rules", () => {
  it("ATC-04 gives 22 points for one project, QA 79 and one certificate", () => {
    expect(competencyPoints([79], 1)).toBe(22);
  });
  it("ATC-05 counts at most four certificates and never awards a tier without delivery", () => {
    expect(competencyPoints([], 6)).toBe(20);
    expect(badgeFor(0, 20)).toBe("New");
  });
  it.each([[1, 9, "New"], [1, 10, "Bronze"], [2, 45, "Bronze"], [3, 44, "Bronze"], [3, 45, "Silver"], [5, 90, "Gold"], [10, 179, "Gold"], [10, 180, "Platinum"]])(
    "ATC-06 %i projects and %i points earn %s", (n, p, badge) => expect(badgeFor(n, p)).toBe(badge));
  it("ATC-07 uses the neutral value 50 when a component has no observations", () => {
    expect(reputationScore({})).toBe(50);
    expect(reputationScore({ outcome: 100 })).toBe(72.5);
  });
});

describe("Credit rules", () => {
  it("ATC-08 limits a grant to the space left under the cap of 20", () => {
    expect(capGrant(10, 0)).toBe(10);
    expect(capGrant(3, 18)).toBe(2);
    expect(capGrant(3, 20)).toBe(0);
  });
});

describe("Scoping rules", () => {
  it("ATC-09 passes the gate with all 14 core items and 16 of 20", () => {
    expect(gate(fullBrief, today)).toMatchObject({ completed: 16, coreMissing: [], passed: true, coverage: 80 });
  });
  it("ATC-10 blocks the gate at 15 items even when every core item is present", () => {
    expect(gate({ ...fullBrief, references: "" }, today)).toMatchObject({ completed: 15, passed: false });
  });
  it("ATC-11 blocks the gate when a core item is missing even at 16 items", () => {
    const g = gate({ ...fullBrief, targetUsers: "", risks: "Low bandwidth" }, today);
    expect(g.completed).toBe(16);
    expect(g.passed).toBe(false);
    expect(g.coreMissing).toEqual(["Target users or beneficiaries"]);
  });
  it("ATC-12 rejects milestones whose amounts do not sum to the budget", () => {
    const item = checklist({ ...fullBrief, budget: 30000.01 }, today).find((i) => i.no === 8)!;
    expect(item.done).toBe(false);
    expect(item.problem).toMatch(/add up/);
  });
  it("ATC-13 rejects a milestone dated after the deadline", () => {
    const milestones = [fullBrief.milestones[0], { ...fullBrief.milestones[1], date: "2027-02-18" }];
    expect(checklist({ ...fullBrief, milestones }, today).find((i) => i.no === 8)!.problem).toMatch(/deadline/);
  });
  it("ATC-14 rounds clarity from coverage and criterion specificity", () => {
    expect(clarityScore(80, [true, true])).toBe(84);
    expect(clarityScore(80, [true, false, false])).toBe(71);
    expect(clarityScore(80, [])).toBe(64);
  });
  it("ATC-15 adds 2.5 creep points per flag and never exceeds 10", () => {
    expect(creepRisk(fullBrief)).toEqual({ score: 0, flags: [] });
    expect(creepRisk(emptyBrief).score).toBe(7.5);
    expect(creepRisk({ ...emptyBrief, goals: "Build everything as needed" }).score).toBe(10);
  });
  it.each([[4999, "Significantly Below Market"], [5000, "Low"], [7999, "Low"], [8000, "Realistic"]])("ATC-16 budget %i against a median of 10000 is %s", (b, r) => {
    expect(budgetRating(b, [9000, 10000, 11000])).toBe(r);
  });
  it("ATC-17 invents no budget rating without comparable samples", () => {
    expect(budgetRating(5000, [])).toBe("Insufficient sample data");
  });
});

const base: Candidate = {
  accountId: "b", active: true, emailConfirmed: true, identityApproved: true, profileComplete: true, availability: "Available",
  minBudget: null, skills: ["react"], similarity: 0.8, skillSimilarity: { react: 1 }, hasRelevantCredential: false, reputation: 50,
};
const project = { ownerId: "owner", budget: 30000, skills: ["react"], open: true };

describe("Matching rules", () => {
  it.each<[string, Partial<Candidate>]>([
    ["suspended", { active: false }], ["unconfirmed email", { emailConfirmed: false }], ["unapproved identity", { identityApproved: false }],
    ["incomplete profile", { profileComplete: false }], ["unavailable", { availability: "Unavailable" }], ["project owner", { accountId: "owner" }],
    ["minimum budget too high", { minBudget: 30000.01 }], ["skill similarity below 0.50", { skills: ["css"], skillSimilarity: { react: 0.49 } }],
  ])("ATC-18 excludes a candidate: %s", (_n, patch) => expect(isEligible({ ...base, ...patch }, project)).toBe(false));
  it("ATC-19 accepts a newcomer and the exact similarity boundary", () => {
    expect(isEligible(base, project)).toBe(true);
    expect(isEligible({ ...base, skills: ["reactjs"], skillSimilarity: { react: 0.5 } }, project)).toBe(true);
  });
  it("ATC-20 applies the 50/15/10/15/10 weights", () => {
    expect(rank([base], project)[0].total).toBe(75);
    expect(rank([{ ...base, similarity: 1, hasRelevantCredential: true, reputation: 100 }], project)[0].total).toBe(100);
  });
  it("ATC-21 drops totals below 50 and breaks ties by relevance then reference", () => {
    expect(rank([{ ...base, similarity: 0.1, availability: "Limited" }], project)).toEqual([]);
    expect(rank([{ ...base, accountId: "c" }, { ...base, accountId: "a" }], project).map((r) => r.accountId)).toEqual(["a", "c"]);
  });
  it("ATC-22 clamps cosine similarity to the range 0 to 1", () => {
    expect(cosine([1, 0], [-1, 0])).toBe(0);
    expect(cosine([1, 2], [1, 2])).toBeCloseTo(1);
    expect(cosine([0, 0], [1, 0])).toBe(0);
  });
});

describe("Screening rules", () => {
  it.each([[69, 0.85, [], "Clear"], [70, 0.99, [], "Held"], [10, 0.84, [], "Held"], [10, 0.99, ["Duplicate submission"], "Held"]])(
    "ATC-23 risk %i, confidence %f, blocking %j gives %s", (risk, confidence, blocking, out) =>
      expect(screeningOutcome({ risk, confidence, blocking: blocking as string[] })).toBe(out));
  it("ATC-24 detects unsafe links and blocked terms but not ordinary text", () => {
    expect(ruleSignals("Pay a registration fee at http://bit.ly/x", false).length).toBeGreaterThanOrEqual(2);
    expect(ruleSignals("Build a portal with https://example.test as reference", false)).toEqual([]);
    expect(ruleSignals("Clean", true)).toEqual(["Duplicate submission"]);
  });
});
