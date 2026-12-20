"use client";
import { Plus, Trash2 } from "lucide-react";
import { useState, type ChangeEvent } from "react";
import { saveBrief } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { Area, Choice, Columns, Field, Panel, Row, Stack } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { rupees } from "@/lib/format";
import { CATEGORIES, gate, type Brief, type Milestone } from "@/server/rules/scoping";

type TextKey = { [K in keyof Brief]: Brief[K] extends string ? K : never }[keyof Brief];
type Change = ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>;
const number = (value: string) => (value === "" || Number.isNaN(Number(value)) ? null : Number(value));
const noMilestone: Milestone = { title: "", amount: 0, date: "", criteria: "" };

export function BriefEditor({ projectId, initial }: { projectId: string; initial: Brief }) {
  const [brief, setBrief] = useState(initial);
  const set = (patch: Partial<Brief>) => setBrief((b) => ({ ...b, ...patch }));
  const text = (key: TextKey) => ({ name: key, value: brief[key], onChange: (e: Change) => set({ [key]: e.target.value }) });
  const setMilestone = (index: number, patch: Partial<Milestone>) => set({ milestones: brief.milestones.map((m, i) => (i === index ? { ...m, ...patch } : m)) });

  const total = brief.milestones.reduce((sum, m) => sum + Math.round(m.amount * 100), 0) / 100;
  const matches = brief.budget !== null && Math.round(brief.budget * 100) === Math.round(total * 100);
  const progress = gate(brief);

  return (
    // Drafts may be incomplete, so the buttons skip browser validation and the PRD checklist reports what is missing.
    <ActionForm action={saveBrief} hidden={{ projectId, brief: JSON.stringify(brief) }} footer={
      <div className="sticky bottom-0 -mx-4 flex flex-wrap gap-2 border-t bg-background px-4 py-3 sm:-mx-7 sm:px-7">
        <Button type="submit" name="intent" value="save" variant="outline" formNoValidate>Save draft</Button>
        <Button type="submit" name="intent" value="generate" formNoValidate>Save and generate PRD</Button>
      </div>}>
      <Columns>
        <Stack>
          <Panel title="Project details">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Project title" maxLength={120} required {...text("title")} />
              <Choice label="Work category" required options={[["", "Choose a category"], ...CATEGORIES]} {...text("category")} />
              <Area label="Problem and goals" maxLength={3000} required {...text("goals")} />
              <Field label="Project budget (PKR)" name="budget" type="number" min="0" step="0.01" inputMode="decimal" required value={brief.budget ?? ""} onChange={(e) => set({ budget: number(e.target.value) })} />
              <Field label="Delivery deadline" type="date" hint="Every milestone must fit this date." required {...text("deadline")} />
              <Field label="Target users" maxLength={500} required {...text("targetUsers")} />
              <Field label="Required skills" maxLength={500} hint="Separate skills with commas." required {...text("skills")} />
              <Area label="Deliverables" maxLength={3000} hint="Put each named deliverable on its own line." required {...text("deliverables")} />
              <Area label="Overall success criteria" maxLength={2000} required {...text("successCriteria")} />
              <Area label="Constraints" maxLength={2000} hint={'Write "None" if there are none.'} required {...text("constraints")} />
              <Area label="Out-of-scope items" maxLength={2000} hint={'Write "None" if there are none.'} required {...text("exclusions")} />
            </div>
          </Panel>
          <Panel title="Milestones and acceptance">
            <ol className="grid gap-5">{brief.milestones.map((m, i) => (
              <li key={i} className="grid gap-4 border-b pb-5 sm:grid-cols-2">
                <div className="flex items-center justify-between gap-3 sm:col-span-2"><h3 className="text-sm font-semibold">Milestone {i + 1}</h3>
                  <Button type="button" variant="ghost" size="sm" onClick={() => set({ milestones: brief.milestones.filter((_, x) => x !== i) })}><Trash2 aria-hidden="true" />Remove<span className="sr-only"> milestone {i + 1}</span></Button></div>
                <Field id={`m${i}-title`} name={`m${i}-title`} label="Title" maxLength={120} wide required value={m.title} onChange={(e) => setMilestone(i, { title: e.target.value })} />
                <Field id={`m${i}-amount`} name={`m${i}-amount`} label="Amount (PKR)" type="number" min="0" step="0.01" inputMode="decimal" required value={m.amount || ""} onChange={(e) => setMilestone(i, { amount: number(e.target.value) ?? 0 })} />
                <Field id={`m${i}-date`} name={`m${i}-date`} label="Due date" type="date" max={brief.deadline || undefined} required value={m.date} onChange={(e) => setMilestone(i, { date: e.target.value })} />
                <Area id={`m${i}-criteria`} name={`m${i}-criteria`} label="Acceptance criteria" maxLength={1500} hint="Describe a result that both parties can observe." required value={m.criteria} onChange={(e) => setMilestone(i, { criteria: e.target.value })} />
              </li>))}</ol>
            {!brief.milestones.length && <p className="text-sm text-muted-foreground">No milestone yet. The PRD needs at least one.</p>}
            <Button type="button" variant="outline" className="mt-4" disabled={brief.milestones.length >= 20} onClick={() => set({ milestones: [...brief.milestones, noMilestone] })}><Plus aria-hidden="true" />Add milestone</Button>
          </Panel>
          <Panel title="Optional details">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Technical preferences" maxLength={500} {...text("technical")} />
              <Field label="Reference assets" maxLength={1000} {...text("references")} />
              <Field label="Dependencies and access" maxLength={1000} {...text("dependencies")} />
              <Field label="Risks and assumptions" maxLength={1000} {...text("risks")} />
              <Field label="Communication preferences" maxLength={500} {...text("communication")} />
              <Field label="Preferred start window" maxLength={200} {...text("startWindow")} />
            </div>
          </Panel>
        </Stack>
        <Stack>
          <Panel title="Budget check">
            <div aria-live="polite">
              <Row label="Project budget">{brief.budget === null ? "Not set" : rupees(brief.budget)}</Row>
              <Row label="Milestone total">{rupees(total)}</Row>
              <p className={`mt-3 text-xs font-semibold ${matches ? "text-success" : "text-warning"}`}>{matches ? "The milestones add up to the budget." : "The milestone total must equal the budget."}</p>
            </div>
          </Panel>
          <Panel title="Terms">
            <Field label="Revisions per milestone" name="revisions" type="number" min="0" max="20" step="1" required value={brief.revisions ?? ""} onChange={(e) => set({ revisions: number(e.target.value) })} hint="Two is the starting value. Both parties agree on it later." />
          </Panel>
          <Panel title="Before matching">
            <Row label="Checklist items">{progress.completed} of 20</Row>
            <Row label="Required items missing">{progress.coreMissing.length}</Row>
            {progress.coreMissing.length > 0 && <ul className="mt-3 ml-5 list-disc text-xs leading-relaxed text-muted-foreground">{progress.coreMissing.map((label) => <li key={label}>{label}</li>)}</ul>}
            <p className="mt-3 text-xs leading-relaxed text-muted-foreground">Approval needs all 14 required items and at least 16 items in total. You can save and generate a PRD before that.</p>
          </Panel>
        </Stack>
      </Columns>
    </ActionForm>
  );
}
