export const MAX_INVITATIONS = 5;
const MIN_SIMILARITY = 0.5;
const MIN_TOTAL = 50;

export type Candidate = {
  accountId: string; active: boolean; emailConfirmed: boolean; identityApproved: boolean; profileComplete: boolean;
  availability: "Available" | "Limited" | "Unavailable"; minBudget: number | null; skills: string[];
  /** Similarity of the whole profile to the project, 0 to 1. */
  similarity: number;
  /** Best similarity of any declared skill to each required skill, 0 to 1. */
  skillSimilarity: Record<string, number>;
  hasRelevantCredential: boolean; reputation: number;
};
export type MatchProject = { ownerId: string; budget: number; skills: string[]; open: boolean };
export type Ranked = { accountId: string; relevance: number; verification: number; availability: number; reputation: number; budget: number; total: number };

export const normalizeSkill = (s: string) => s.trim().toLowerCase();
export const splitList = (text: string) => [...new Set(text.split(/[,\n]/).map((s) => s.trim()).filter(Boolean))];

export function cosine(a: number[], b: number[]) {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) { dot += a[i] * b[i]; na += a[i] ** 2; nb += b[i] ** 2; }
  return na && nb ? Math.min(1, Math.max(0, dot / Math.sqrt(na * nb))) : 0;
}

export function isEligible(c: Candidate, p: MatchProject) {
  if (!p.open || c.accountId === p.ownerId) return false;
  if (!c.active || !c.emailConfirmed || !c.identityApproved || !c.profileComplete || c.availability === "Unavailable") return false;
  if (c.minBudget !== null && c.minBudget > p.budget) return false;
  const own = new Set(c.skills.map(normalizeSkill));
  return p.skills.every((s) => own.has(normalizeSkill(s)) || (c.skillSimilarity[s] ?? 0) >= MIN_SIMILARITY);
}

export function rank(candidates: Candidate[], project: MatchProject): Ranked[] {
  const round = (n: number) => Math.round(n * 10) / 10;
  return candidates.filter((c) => isEligible(c, project)).map((c) => {
    const relevance = round(c.similarity * 100);
    const verification = c.hasRelevantCredential ? 100 : 50;
    const availability = c.availability === "Available" ? 100 : 50;
    const total = round(0.5 * relevance + 0.15 * verification + 0.1 * availability + 0.15 * c.reputation + 0.1 * 100);
    return { accountId: c.accountId, relevance, verification, availability, reputation: c.reputation, budget: 100, total };
  }).filter((r) => r.total >= MIN_TOTAL)
    .sort((a, b) => b.total - a.total || b.relevance - a.relevance || (a.accountId < b.accountId ? -1 : 1));
}
