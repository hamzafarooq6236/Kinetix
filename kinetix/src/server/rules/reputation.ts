/** 10N + sum(floor(q/10)) + 5 x min(K, 4), where `qa` holds each completed project's mean original QA score. */
export const competencyPoints = (qa: number[], certificates: number) =>
  10 * qa.length + qa.reduce((sum, q) => sum + Math.floor(q / 10), 0) + 5 * Math.min(certificates, 4);

const TIERS = [["Platinum", 10, 180], ["Gold", 5, 90], ["Silver", 3, 45], ["Bronze", 1, 10]] as const;
export type Badge = (typeof TIERS)[number][0] | "New";

export const badgeFor = (completed: number, points: number): Badge =>
  TIERS.find(([, n, p]) => completed >= n && points >= p)?.[0] ?? "New";

/** Component rates are percentages; a component without observations counts as 50. */
export const reputationScore = (r: { outcome?: number; onTime?: number; firstPass?: number }) =>
  0.45 * (r.outcome ?? 50) + 0.35 * (r.onTime ?? 50) + 0.2 * (r.firstPass ?? 50);
