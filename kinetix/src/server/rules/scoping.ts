import { splitList } from "./matching";

export const CATEGORIES = ["Software development", "Design", "Content", "Documentation", "Data analysis"] as const;
export type Milestone = { title: string; amount: number; date: string; criteria: string };
export type Brief = {
  title: string; category: string; goals: string; budget: number | null; deadline: string; deliverables: string; skills: string;
  milestones: Milestone[]; revisions: number | null; exclusions: string; constraints: string; targetUsers: string; successCriteria: string;
  technical: string; references: string; dependencies: string; risks: string; communication: string; startWindow: string;
};
export const emptyBrief: Brief = {
  title: "", category: "", goals: "", budget: null, deadline: "", deliverables: "", skills: "", milestones: [], revisions: null,
  exclusions: "", constraints: "", targetUsers: "", successCriteria: "", technical: "", references: "", dependencies: "", risks: "",
  communication: "", startWindow: "",
};
export type ChecklistItem = { no: number; label: string; core: boolean; done: boolean; problem?: string };

const OPEN_ENDED = /\b(etc\.?|as needed|as required|and more|unlimited|ongoing|everything|anything|whatever)(?![a-z])/i;
const paisa = (n: number) => Math.round(n * 100);
const iso = (d: Date) => d.toISOString().slice(0, 10);
const validDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && iso(new Date(s)) === s;

function milestoneProblem(b: Brief): string | undefined {
  if (!b.milestones.length) return "Add at least one milestone.";
  if (b.milestones.some((m) => !m.title.trim() || !(m.amount > 0) || !validDate(m.date))) return "Give every milestone a title, a positive amount and a date.";
  if (b.budget === null || b.milestones.reduce((s, m) => s + paisa(m.amount), 0) !== paisa(b.budget)) return "Milestone amounts must add up to the project budget.";
  if (b.milestones.some((m) => m.date > b.deadline)) return "Every milestone date must fit the project deadline.";
}

export function checklist(b: Brief, today = new Date()): ChecklistItem[] {
  const item = (no: number, label: string, problem: string | undefined | false): ChecklistItem =>
    ({ no, label, core: no <= 14, done: !problem, ...(problem ? { problem } : {}) });
  const text = (no: number, label: string, value: string) => item(no, label, !value.trim() && "Not filled in yet.");
  return [
    text(1, "Project title", b.title),
    item(2, "Supported work category", !(CATEGORIES as readonly string[]).includes(b.category) && "Choose a supported category."),
    text(3, "Goals and problem to solve", b.goals),
    item(4, "Budget in PKR", !(b.budget !== null && b.budget > 0) && "Enter a positive budget."),
    item(5, "Delivery deadline", !validDate(b.deadline) ? "Enter the deadline." : b.deadline < iso(today) && "The deadline is in the past."),
    text(6, "Named deliverables", b.deliverables),
    item(7, "Required skills", !splitList(b.skills).length && "Enter at least one skill."),
    item(8, "Milestones with amounts and dates", milestoneProblem(b)),
    item(9, "Acceptance criteria per milestone", (!b.milestones.length || b.milestones.some((m) => !m.criteria.trim())) && "Every milestone needs acceptance criteria."),
    item(10, "Revision allowance per milestone", !(b.revisions !== null && Number.isInteger(b.revisions) && b.revisions >= 0) && "Enter the number of revisions."),
    text(11, "Out-of-scope items", b.exclusions),
    text(12, "Constraints", b.constraints),
    text(13, "Target users or beneficiaries", b.targetUsers),
    text(14, "Overall success criteria", b.successCriteria),
    text(15, "Preferred technical environment", b.technical),
    text(16, "Reference assets or links", b.references),
    text(17, "Dependencies and required access", b.dependencies),
    text(18, "Risks and assumptions", b.risks),
    text(19, "Communication preferences", b.communication),
    text(20, "Preferred start window", b.startWindow),
  ];
}

export function gate(b: Brief, today = new Date()) {
  const items = checklist(b, today);
  const completed = items.filter((i) => i.done).length;
  const coreMissing = items.filter((i) => i.core && !i.done).map((i) => i.label);
  return { items, completed, coverage: (100 * completed) / 20, coreMissing, passed: !coreMissing.length && completed >= 16 };
}

/** `specific` states, per acceptance criterion, whether it has an observable pass condition. */
export function clarityScore(coverage: number, specific: boolean[]) {
  const share = specific.length ? (100 * specific.filter(Boolean).length) / specific.length : 0;
  return Math.round(0.8 * coverage + 0.2 * share);
}

export function creepRisk(b: Brief) {
  const scope = [b.goals, b.deliverables, b.successCriteria, ...b.milestones.map((m) => m.criteria)].join("\n");
  const flags = [
    ...(b.revisions === null ? ["Undefined revisions"] : []),
    ...(!b.deliverables.trim() || OPEN_ENDED.test(b.deliverables) ? ["Unclear deliverables"] : []),
    ...(!b.deadline ? ["Missing deadline"] : []),
    ...(OPEN_ENDED.test(scope) ? ["Open-ended requirements"] : []),
  ];
  return { score: Math.min(10, 2.5 * flags.length), flags };
}

export function median(values: number[]) {
  const s = [...values].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function budgetRating(budget: number, samples: number[]) {
  if (!samples.length) return "Insufficient sample data";
  const ratio = budget / median(samples);
  return ratio < 0.5 ? "Significantly Below Market" : ratio < 0.8 ? "Low" : "Realistic";
}
