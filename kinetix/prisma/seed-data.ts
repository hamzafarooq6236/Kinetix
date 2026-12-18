import type { PrismaClient } from "@prisma/client";

// id, name, module, tier, trigger, output, human gate, threshold, implemented in this increment
const FUNCTIONS: [string, string, number, string, string, string, number, boolean][] = [
  ["AG-01", "PRD Generation", 2, "Client brief or clarification", "Structured PRD draft", "Client approves every PRD", 0.8, true],
  ["AG-02", "Semantic Match", 3, "Approved PRD or explicit retry", "Similarity of eligible candidates", "Client confirms an uncertain shortlist before invitations", 0.8, true],
  ["AG-03", "QA Evaluation", 7, "Formal milestone submission", "Criteria, score, verdict and confidence", "Client gives final acceptance", 0.85, false],
  ["CAP-01", "Scope Clarity", 2, "PRD draft", "Criterion judgements and gaps", "Client acknowledges uncertainty with approval", 0.75, true],
  ["CAP-02", "Budget Realism", 2, "Budget provided", "Advisory text for the rating", "Client acknowledges advisory uncertainty", 0.75, true],
  ["CAP-03", "Match Explanation", 3, "Ranked candidates", "Plain-language factors", "Client acknowledges uncertainty", 0.75, true],
  ["CAP-04", "Proposal Scorer", 4, "Proposal version", "Component and total score", "Admin reviews a low-confidence score", 0.8, false],
  ["CAP-05", "Contract Draft", 4, "Proposal selection or amendment", "Draft terms", "Both parties approve the same version", 0.85, false],
  ["CAP-06", "QA Gap Writer", 7, "AG-03 output", "Criteria-level gaps", "Client reviews uncertainty with the QA decision", 0.8, false],
  ["CAP-07", "Fraud Risk Scorer", 1, "Posting or proposal submission", "Risk, reasons and confidence", "Admin reviews flagged or uncertain results", 0.85, true],
  ["CAP-08", "Ticket Triage", 9, "Ticket submitted", "Category and priority", "Admin confirms or corrects", 0.75, false],
  ["CAP-09", "Conversation Summarizer", 9, "50 new human messages", "Thread summary", "One party approves an uncertain summary", 0.75, false],
];
// Seeded prototype amounts in PKR. They are demonstration data, not researched market prices.
const RATES: Record<string, number[]> = {
  "Software development": [24000, 30000, 36000, 45000, 28000], Design: [9000, 12000, 15000, 20000], Content: [5000, 7500, 9000], Documentation: [6000, 8000, 11000], "Data analysis": [12000, 18000, 22000],
};

/** Reference data that every environment needs. Safe to run repeatedly. */
export async function seedReference(db: PrismaClient) {
  const model = process.env.AI_MODEL ?? "gpt-4o-mini";
  for (const [id, name, module, trigger, outputType, humanGate, threshold, implemented] of FUNCTIONS) {
    await db.aiFunction.upsert({
      where: { id }, update: { implemented },
      create: { id, name, module, tier: id.startsWith("AG") ? "Agent" : "Capability", trigger, outputType, humanGate, threshold, model, implemented, configs: { create: { version: 1, threshold, model, reason: "Initial approved configuration" } } },
    });
  }
  await db.aiBudget.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } });
  if (!(await db.categoryRate.count()))
    await db.categoryRate.createMany({ data: Object.entries(RATES).flatMap(([category, list]) => list.map((amount) => ({ category, amount, capturedOn: new Date("2026-10-26") }))) });
}
