"use client";
import { CircleAlert, CornerDownRight, RefreshCw, TriangleAlert, UserRoundCheck } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { CostMeter, Mono, Stepper, Worker } from "@/components/system";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PROJECT, TASKS } from "@/lib/demo";
import { rupees } from "@/lib/format";
import { cn } from "@/lib/utils";

const EXAMPLE = "A web portal for our university's student societies. Societies publish events, students register once per event with their university email, and coordinators export attendance as a spreadsheet. We need it before the spring semester starts in February.";
const PROGRESS = ["Reading your brief", "Splitting the work into milestones", "Matching each task to a person, an agent or both", "Estimating time and cost"];
const ASSUMPTIONS = ["Students sign in with their university email address.", "Up to 40 societies and 2,000 students in the first semester.", "No ticket payments inside the portal.", "English only."];
const RISKS: [string, "High" | "Medium"][] = [["University sign-in may need approval from the IT office, which can take weeks.", "High"], ["Coordinators have not confirmed the attendance spreadsheet's columns.", "Medium"]];
type Kind = "person" | "agent" | "hybrid";
const kindOf = (t: (typeof TASKS)[number]): Kind => !t.assignee.agent ? "person" : t.id === "KX-103" ? "hybrid" : "agent";

export function ScopingAssistant({ failed }: { failed?: boolean }) {
  const [brief, setBrief] = useState(""), [stage, setStage] = useState<"brief" | "drafting" | "plan" | "failed">("brief"), [line, setLine] = useState(0);
  const [tasks, setTasks] = useState(() => TASKS.map((t) => ({ ...t, kind: kindOf(t) })));
  const [assumptions, setAssumptions] = useState(ASSUMPTIONS);
  useEffect(() => {
    if (stage !== "drafting") return;
    const id = setInterval(() => setLine((n) => {
      if (n + 1 < PROGRESS.length) return n + 1;
      clearInterval(id); setStage(failed ? "failed" : "plan"); return n;
    }), 900);
    return () => clearInterval(id);
  }, [stage, failed]);
  const low = tasks.reduce((s, t) => s + t.estimate[0], 0), high = tasks.reduce((s, t) => s + t.estimate[1], 0);
  const steps = (["Describe", "Plan", "Approve", "Build", "Accept"] as const).map((label, i) => ({ label, state: (i < (stage === "plan" ? 1 : 0) ? "done" : i === (stage === "plan" ? 1 : 0) ? "current" : "todo") as "done" | "current" | "todo" }));

  return (
    <div className="grid gap-8">
      <Stepper label="Posting progress" steps={steps} />
      <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); if (brief.trim().length < 40) return; setLine(0); setStage("drafting"); }}>
        <label htmlFor="brief" className="text-[0.9375rem] font-semibold">Describe what you need</label>
        <p id="brief-hint" className="text-sm text-muted-foreground">Plain words are fine. Say who will use it, what they must be able to do, and any deadline. At least 40 characters.</p>
        <textarea id="brief" aria-describedby="brief-hint" value={brief} onChange={(e) => setBrief(e.target.value)} rows={5} maxLength={3000} readOnly={stage === "drafting"}
          className="min-h-36 rounded-xl border border-input bg-card p-4 text-base leading-relaxed" placeholder="For example: a portal where our societies publish events and students register once per event." />
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" disabled={stage === "drafting" || brief.trim().length < 40}>{stage === "plan" ? "Draft the plan again" : stage === "drafting" ? "Drafting the plan" : "Draft the plan"}</Button>
          {!brief && <Button type="button" variant="ghost" onClick={() => setBrief(EXAMPLE)}><CornerDownRight />Use an example brief</Button>}
          <span className="ml-auto font-mono text-xs text-muted-foreground">{brief.length} / 3000</span>
        </div>
      </form>

      {stage === "drafting" && (
        <section aria-busy="true" aria-labelledby="drafting" className="grid gap-4 rounded-xl border bg-card p-5">
          <h2 id="drafting" className="text-[0.9375rem] font-semibold">Drafting your plan</h2>
          <ol aria-live="polite" className="grid gap-1.5 font-mono text-xs">{PROGRESS.slice(0, line + 1).map((p, i) => <li key={p} className={i === line ? "text-foreground" : "text-muted-foreground"}>{i < line ? "done  " : "...   "}{p}</li>)}</ol>
          <div className="grid gap-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-14" />)}</div>
        </section>
      )}

      {stage === "failed" && (
        <section role="alert" className="grid gap-3 rounded-xl border border-danger/30 bg-danger-surface p-5 text-danger">
          <p className="flex items-center gap-2 font-semibold"><CircleAlert className="size-4" aria-hidden="true" />The plan could not be drafted</p>
          <p className="text-sm text-foreground/80">The assistant did not answer in time. Your brief is kept exactly as you wrote it, and nothing was charged.</p>
          <div className="flex flex-wrap gap-2"><Button onClick={() => { setLine(0); setStage("drafting"); }}><RefreshCw />Try again</Button><Button variant="outline">Ask a person to scope it</Button></div>
        </section>
      )}

      {stage === "plan" && (
        <section aria-labelledby="plan" className="grid gap-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div><h2 id="plan" className="text-xl font-semibold">Plan, version 1</h2>
              <p className="mt-1 text-sm text-muted-foreground">Drafted by the Scoping Assistant from your brief. Every field can be edited. Nothing is funded until you approve the plan and then each milestone.</p></div>
            <div className="flex flex-wrap gap-2"><Button variant="outline" size="sm" onClick={() => { setLine(0); setStage("drafting"); }}><RefreshCw />Regenerate</Button><Button variant="ghost" size="sm"><UserRoundCheck />Ask a person to review</Button></div>
          </div>

          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
            <div className="grid content-start gap-6">
              {PROJECT.milestones.map((m) => (
                <section key={m.n} aria-labelledby={`m${m.n}`} className="rounded-xl border bg-card">
                  <header className="flex flex-wrap items-baseline justify-between gap-2 border-b px-4 py-3"><h3 id={`m${m.n}`} className="font-semibold">Milestone {m.n}: {m.title}</h3><span className="text-xs text-muted-foreground">Due {m.due}</span></header>
                  <ul className="divide-y">{tasks.filter((t) => t.milestone === m.n).map((t) => (
                    <li key={t.id} className="grid items-center gap-3 px-4 py-3 md:grid-cols-[minmax(0,1fr)_210px_150px]">
                      <label className="sr-only" htmlFor={`${t.id}-t`}>Task {t.id} title</label>
                      <input id={`${t.id}-t`} value={t.title} onChange={(e) => setTasks((l) => l.map((x) => x.id === t.id ? { ...x, title: e.target.value } : x))} className="h-9 min-w-0 rounded-md border border-transparent bg-transparent px-2 text-sm font-medium hover:border-border focus:border-input" />
                      <div className="grid gap-1.5">
                        <label className="sr-only" htmlFor={`${t.id}-k`}>Who does {t.id}</label>
                        <select id={`${t.id}-k`} value={t.kind} onChange={(e) => setTasks((l) => l.map((x) => x.id === t.id ? { ...x, kind: e.target.value as Kind } : x))} className="h-9 rounded-md border border-input bg-card px-2 text-sm">
                          <option value="person">A person</option><option value="agent">An agent</option><option value="hybrid">Agent, then a person</option>
                        </select>
                        <span className="pl-1"><Worker name={t.assignee.name} agent={t.kind !== "person" && !!t.assignee.agent} size={20} sub={t.kind === "hybrid" ? `checked by ${t.assignee.supervisor ?? "Sana Iqbal"}` : undefined} /></span>
                      </div>
                      <Mono className="text-xs text-muted-foreground md:text-right">{t.estimate[0] === t.estimate[1] ? rupees(t.estimate[0]) : `${rupees(t.estimate[0])} to ${rupees(t.estimate[1])}`}</Mono>
                    </li>
                  ))}</ul>
                </section>
              ))}
            </div>

            <aside className="grid content-start gap-5">
              <section className="rounded-xl border bg-card p-4"><CostMeter label="Plan estimate" estimate={[low, high]} spent={Math.round((low + high) / 2)} budget={PROJECT.budget} state="estimate" /><p className="mt-3 text-xs text-muted-foreground">About 6 weeks. Agent runs are {rupees(tasks.filter((t) => t.kind !== "person").reduce((s, t) => s + t.estimate[1], 0))} at most.</p></section>
              <section aria-labelledby="assume" className="rounded-xl border border-dashed bg-card p-4">
                <h3 id="assume" className="text-sm font-semibold">Assumptions the assistant made</h3>
                <p className="mt-1 text-xs text-muted-foreground">These were not in your brief. Correct any that are wrong; the estimate depends on them.</p>
                <ul className="mt-3 grid gap-2">{assumptions.map((a, i) => (
                  <li key={i}><label className="sr-only" htmlFor={`as${i}`}>Assumption {i + 1}</label><textarea id={`as${i}`} value={a} rows={2} onChange={(e) => setAssumptions((l) => l.map((x, j) => j === i ? e.target.value : x))} className="w-full resize-none rounded-md border border-transparent bg-muted/60 px-2 py-1.5 text-sm hover:border-border focus:border-input" /></li>
                ))}</ul>
              </section>
              <section aria-labelledby="risks" className="rounded-xl border bg-card p-4">
                <h3 id="risks" className="text-sm font-semibold">Risks</h3>
                <ul className="mt-3 grid gap-3 text-sm">{RISKS.map(([r, level]) => <li key={r} className="grid grid-cols-[auto_1fr] gap-2"><TriangleAlert className={cn("mt-0.5 size-4", level === "High" ? "text-danger" : "text-warning")} aria-hidden="true" /><span>{r} <span className="text-xs font-medium text-muted-foreground">{level} risk</span></span></li>)}</ul>
              </section>
            </aside>
          </div>

          <div className="sticky bottom-0 -mx-4 flex flex-wrap items-center justify-between gap-3 border-t bg-background/95 px-4 py-3 sm:-mx-8 sm:px-8">
            <p className="text-sm text-muted-foreground">Approving opens the workspace. You fund milestone 1 next; nothing is charged now.</p>
            <Link href={`/workspace/${PROJECT.id}`} className={buttonVariants({ variant: "lime" })}>Approve plan and open workspace</Link>
          </div>
        </section>
      )}
    </div>
  );
}
