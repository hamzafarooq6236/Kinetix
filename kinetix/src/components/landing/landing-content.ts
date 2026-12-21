/**
 * Copy and illustrative data for the public landing page (`/`).
 *
 * Every number shown on the page is defined here so a unit test can hold the
 * page to the SRS: the R14 weights, the 20-item PRD gate and the badge tiers.
 * The candidates and the PRD are illustrative and the page says so.
 */

export type MatchAxis =
  | "relevance"
  | "verification"
  | "reputation"
  | "availability"
  | "budgetFit";

/** SRS R14 weighted ranking, in the order the page shows it. */
export const MATCH_WEIGHTS: ReadonlyArray<{
  axis: MatchAxis;
  label: string;
  percent: number;
  note: string;
}> = [
  {
    axis: "relevance",
    label: "Relevance",
    percent: 50,
    note: "Every required skill matched exactly or by semantic similarity of at least 0.50.",
  },
  {
    axis: "verification",
    label: "Verification",
    percent: 15,
    note: "Confirmed email, approved identity declaration and approved evidence.",
  },
  {
    axis: "reputation",
    label: "Reputation",
    percent: 15,
    note: "Starts at a neutral 50 until delivered work is observed.",
  },
  {
    axis: "availability",
    label: "Availability",
    percent: 10,
    note: "Declared availability for new work.",
  },
  {
    axis: "budgetFit",
    label: "Budget Fit",
    percent: 10,
    note: "The freelancer's minimum budget against the project budget.",
  },
];

/** The formula sentence, built from the weights so the two cannot drift apart. */
export const MATCH_FORMULA = MATCH_WEIGHTS.map(
  (w) => `${w.percent}% ${w.label}`,
).join(" · ");

/** Candidates scoring below this total are left off the ranked list. */
export const MATCH_INCLUSION_FLOOR = 50;

export type AxisScores = Record<MatchAxis, number>;

/** Weighted total (0–100), rounded for display. */
export function weightedTotal(scores: AxisScores): number {
  const total = MATCH_WEIGHTS.reduce(
    (sum, w) => sum + (w.percent / 100) * scores[w.axis],
    0,
  );
  return Math.round(total);
}

export interface SampleCandidate {
  name: string;
  role: string;
  credentials: string[];
  scores: AxisScores;
}

/** Synthetic profiles. Their totals are computed with `weightedTotal`. */
export const SAMPLE_CANDIDATES: ReadonlyArray<SampleCandidate> = [
  {
    name: "Sana Tariq",
    role: "Lead Engineer · FinTech & POS",
    credentials: ["Identity Verified", "3 Credentials"],
    scores: {
      relevance: 94,
      verification: 100,
      reputation: 88,
      availability: 100,
      budgetFit: 90,
    },
  },
  {
    name: "Bilal Ahmed",
    role: "Senior Full-Stack · Inventory",
    credentials: ["Identity Verified"],
    scores: {
      relevance: 90,
      verification: 100,
      reputation: 80,
      availability: 80,
      budgetFit: 90,
    },
  },
];

export const PRD_GATE = {
  totalItems: 20,
  coreItems: 14,
  minimumComplete: 16,
} as const;

/** Illustrative PRD v2 used by the hero preview and the sample PRD section. */
export const SAMPLE_PRD = {
  title: "Multi-branch pharmacy POS & inventory sync",
  version: "PRD v2",
  itemsComplete: 18,
  budgetPkr: 480_000,
  weeks: 8,
  checks: [
    { code: "CAP-07", label: "Publication screening", status: "Clear", tone: "ok" },
    {
      code: "AG-01",
      label: "Multi-branch sync interval",
      status: "Clarification pending",
      tone: "warn",
    },
  ],
  milestones: [
    { name: "Data model & branch audit", week: 2, amountPkr: 96_000 },
    { name: "Point-of-sale checkout", week: 4, amountPkr: 144_000 },
    { name: "Inventory sync across branches", week: 6, amountPkr: 144_000 },
    { name: "Rollout & staff handover", week: 8, amountPkr: 96_000 },
  ],
} as const;

export function formatPkr(amount: number): string {
  return `PKR ${amount.toLocaleString("en-US")}`;
}

export const BADGE_TIERS: ReadonlyArray<{
  tier: string;
  projects: number;
  points: number;
}> = [
  { tier: "Bronze", projects: 1, points: 10 },
  { tier: "Silver", projects: 3, points: 45 },
  { tier: "Gold", projects: 5, points: 90 },
  { tier: "Platinum", projects: 10, points: 180 },
];

export const PRIMARY_NAV = [
  { href: "#scoping", label: "Scoping" },
  { href: "#matching", label: "Matching" },
  { href: "#passport", label: "Passport" },
] as const;

export const ENTRY_LINKS = {
  register: "/register",
  signIn: "/signin",
} as const;

/** sessionStorage key holding the brief typed on the landing page. */
export const BRIEF_DRAFT_KEY = "kinetix.briefDraft";
