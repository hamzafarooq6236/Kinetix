"use client";
import { AnimatePresence, LayoutGroup, motion, MotionConfig } from "framer-motion";
import { CircleCheck, CirclePause, CirclePlay, Clock, FileText, RotateCcw, Send, Square, TriangleAlert, UserRoundCog, WifiOff } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Avatar, CostMeter, Mono, Worker } from "@/components/system";
import { Button } from "@/components/ui/button";
import { COPY_OPTIONS, DIFF, PROJECT, RUN_LOG, TASKS, THREAD, type Message, type Task } from "@/lib/demo";
import { rupees } from "@/lib/format";
import { cn } from "@/lib/utils";

const COLUMNS = [["todo", "To do"], ["doing", "In progress"], ["review", "Waiting for approval"], ["done", "Done"]] as const;
const ease = [0.22, 1, 0.36, 1] as const;

export function TaskCard({ t, onOpen, selected }: { t: Task; onOpen?: () => void; selected?: boolean }) {
  const running = t.id === "KX-104";
  return (
    <motion.li layout layoutId={t.id} transition={{ duration: 0.22, ease }} className="list-none">
      <button type="button" onClick={onOpen} aria-pressed={selected}
        className={cn("grid w-full gap-3 rounded-xl border bg-card p-3.5 text-left transition-colors duration-150 hover:border-input", selected && "border-foreground")}>
        <span className="flex items-center justify-between gap-2"><Mono className="text-xs text-muted-foreground">{t.id}</Mono>
          {t.status === "review" && <span className="inline-flex h-6 items-center gap-1 rounded-md whitespace-nowrap bg-lime px-2 text-xs font-medium text-lime-ink"><UserRoundCog className="size-3" aria-hidden="true" />Needs a person</span>}
          {running && <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"><span className="size-1.5 animate-pulse rounded-full bg-foreground" aria-hidden="true" />Running</span>}
        </span>
        <span className="text-sm leading-snug font-medium">{t.title}</span>
        <Worker name={t.assignee.name} agent={t.assignee.agent} size={26} sub={t.assignee.supervisor ? `with ${t.assignee.supervisor}` : undefined} />
        <Mono className="text-xs text-muted-foreground">{t.cost ? `${rupees(t.cost)} spent` : `Estimate ${rupees(t.estimate[0])}+`}</Mono>
      </button>
    </motion.li>
  );
}

export function Board({ tasks, open, selected }: { tasks: Task[]; open: (id: string) => void; selected?: string }) {
  return (
    <div className="-mx-4 relative overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0" role="region" aria-label="Task board" tabIndex={0}>
      <div className="grid min-w-[860px] grid-cols-4 gap-3">
        {COLUMNS.map(([key, label]) => {
          const list = tasks.filter((t) => t.status === key);
          return (
            <section key={key} aria-label={`${label}, ${list.length} tasks`} className="grid content-start gap-2 rounded-xl bg-muted/60 p-2">
              <h3 className="flex items-center justify-between px-1.5 pt-1 text-xs font-medium text-muted-foreground"><span>{label}</span><Mono className="text-xs">{list.length}</Mono></h3>
              <ul className="grid gap-2">{list.map((t) => <TaskCard key={t.id} t={t} onOpen={() => open(t.id)} selected={selected === t.id} />)}</ul>
              {!list.length && <p className="rounded-lg border border-dashed px-3 py-6 text-center text-xs text-muted-foreground">Nothing here</p>}
            </section>
          );
        })}
      </div>
    </div>
  );
}

export function Timeline({ tasks, open }: { tasks: Task[]; open: (id: string) => void }) {
  return (
    <ol className="grid gap-6">
      {PROJECT.milestones.map((m) => (
        <li key={m.n}>
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2"><h3 className="text-sm font-semibold">Milestone {m.n}: {m.title}</h3><span className="text-xs text-muted-foreground">Due {m.due}. {rupees(m.amount)}, {m.escrow.toLowerCase()}</span></div>
          <ul className="grid border-l pl-4">{tasks.filter((t) => t.milestone === m.n).map((t) => (
            <li key={t.id} className="relative py-1.5">
              <span aria-hidden="true" className={cn("absolute top-1/2 -left-[21px] size-2.5 -translate-y-1/2 rounded-full ring-2 ring-background", t.status === "done" ? "bg-foreground" : t.status === "review" ? "bg-lime ring-foreground/40" : "bg-muted ring-input")} />
              <button type="button" onClick={() => open(t.id)} className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 rounded-lg px-2 py-2 text-left hover:bg-muted">
                <Mono className="w-14 text-xs text-muted-foreground">{t.id}</Mono>
                <span className="min-w-0 flex-1 basis-48 text-sm font-medium">{t.title}</span>
                <Worker name={t.assignee.name} agent={t.assignee.agent} size={22} />
                <span className="w-28 text-right text-xs text-muted-foreground">{COLUMNS.find(([k]) => k === t.status)?.[1]}, {t.due}</span>
              </button>
            </li>))}</ul>
        </li>
      ))}
    </ol>
  );
}

type RunState = "running" | "paused" | "stopped" | "failed" | "complete";
/** Simulated run of KX-104. A real run would stream the same events from the server. */
export function AgentRunPanel({ fail = false }: { fail?: boolean }) {
  const [shown, setShown] = useState(3), [state, setState] = useState<RunState>("running");
  const cost = Math.min(450, 60 * shown);
  useEffect(() => {
    if (state !== "running") return;
    const id = setInterval(() => setShown((n) => {
      if (fail && n === 4) { setState("failed"); return n; }
      if (n + 1 >= RUN_LOG.length) setState("complete");
      return Math.min(RUN_LOG.length, n + 1);
    }), 2400);
    return () => clearInterval(id);
  }, [state, fail]);
  const label = { running: "Running", paused: "Paused", stopped: "Stopped", failed: "Failed", complete: "Finished, waiting for review" }[state];
  return (
    <section aria-labelledby="run-title" className="rounded-xl border bg-card">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
        <div className="grid gap-1"><h2 id="run-title" className="text-sm font-semibold">Agent run, KX-104</h2><Worker name="Scaffold-3" agent version="3.2" size={24} /></div>
        <span className={cn("inline-flex h-6 items-center gap-1.5 rounded-md px-2 text-xs font-medium", state === "failed" ? "bg-danger-surface text-danger" : state === "complete" ? "bg-success-surface text-success" : "bg-muted text-foreground")}>
          {state === "running" && <span className="size-1.5 animate-pulse rounded-full bg-foreground" aria-hidden="true" />}{label}</span>
      </header>
      <div className="grid gap-4 p-4">
        <p className="text-sm"><span className="text-muted-foreground">Current step: </span>{state === "failed" ? "Tests for quoted names" : RUN_LOG[Math.min(shown, RUN_LOG.length) - 1][1]}</p>
        <ol role="log" aria-live="polite" aria-label="Run log" className="grid max-h-56 gap-1 overflow-y-auto rounded-lg bg-muted p-3 font-mono text-xs leading-relaxed">
          <AnimatePresence initial={false}>{RUN_LOG.slice(0, shown).map(([at, line]) => (
            <motion.li key={at} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2, ease }} className="grid grid-cols-[auto_1fr] gap-3"><span className="text-muted-foreground">{at}</span><span>{line}</span></motion.li>
          ))}</AnimatePresence>
          {state === "failed" && <li className="grid grid-cols-[auto_1fr] gap-3 text-danger"><span>14:05:03</span><span>Test failed: quoted name split into two columns. Run stopped; nothing was changed.</span></li>}
        </ol>
        <CostMeter label="Run cost" estimate={[300, 450]} spent={cost} budget={450} state={state === "complete" ? "final" : "running"} />
        <div className="flex flex-wrap gap-2">
          {state === "running" && <Button variant="outline" size="sm" onClick={() => setState("paused")}><CirclePause />Pause</Button>}
          {state === "paused" && <Button variant="outline" size="sm" onClick={() => setState("running")}><CirclePlay />Resume</Button>}
          {(state === "running" || state === "paused") && <Button variant="ghost" size="sm" onClick={() => setState("stopped")}><Square />Stop</Button>}
          {(state === "failed" || state === "stopped") && <><Button size="sm" onClick={() => { setShown(3); setState("running"); }}><RotateCcw />Retry from step 4</Button><Button variant="outline" size="sm">Escalate to Sana Iqbal</Button></>}
          {state === "complete" && <p className="text-sm text-muted-foreground">Sana Iqbal reviews this change before it can reach you.</p>}
        </div>
      </div>
    </section>
  );
}

type Decision = "pending" | "approved" | "changes" | "reassigned";
export function ApprovalGate({ t, onDecide }: { t: Task; onDecide: (d: Decision) => void }) {
  const [mode, setMode] = useState<"idle" | "changes" | "reassign">("idle"), [choice, setChoice] = useState(1), [done, setDone] = useState<Decision>("pending");
  const isCopy = t.id === "KX-106";
  if (done !== "pending") return (
    <div role="status" className="flex items-center gap-3 rounded-xl border bg-card p-4 text-sm"><CircleCheck className="size-5 text-success" aria-hidden="true" />
      <span><strong className="font-medium">{t.id} {done === "approved" ? "approved" : done === "changes" ? "sent back with your notes" : "reassigned"}.</strong> {done === "approved" ? "It now counts as delivered." : "It stays out of the delivered work until a person approves it."}</span></div>
  );
  return (
    <article aria-labelledby={`${t.id}-gate`} className="min-w-0 rounded-xl border bg-card">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b px-4 py-3">
        <div className="grid gap-1.5"><h3 id={`${t.id}-gate`} className="text-[0.9375rem] font-semibold"><Mono className="mr-2 text-muted-foreground">{t.id}</Mono>{t.title}</h3>
          <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground"><Worker name={t.assignee.name} agent version={t.assignee.version} size={22} /><span>{isCopy ? "Drafted 3 options. Eman Saeed chose option 2." : "Drafted the change. Sana Iqbal reviewed it."}</span></p></div>
        <span className="inline-flex h-6 items-center rounded-md bg-lime px-2 text-xs font-medium text-lime-ink">Waiting for you</span>
      </header>
      <div className="grid gap-3 p-4">
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span>AI output, {t.assignee.name} v{t.assignee.version}</span>
          <span>{isCopy ? "No quality score: copy is judged by a person" : "Checks: 14 of 14 tests pass (QA Sentinel v2.4)"}</span>
          <span>Cost {rupees(t.cost)}</span>
        </p>
        {isCopy ? (
          <fieldset className="grid gap-2"><legend className="mb-1 text-sm font-medium">Headline options</legend>
            {COPY_OPTIONS.map((o, i) => <label key={i} className={cn("flex cursor-pointer gap-3 rounded-lg border p-3 text-sm", choice === i && "border-foreground")}><input type="radio" name={`${t.id}-copy`} checked={choice === i} onChange={() => setChoice(i)} className="mt-0.5 accent-foreground" /><span>{o}{i === 1 && <span className="ml-2 text-xs text-muted-foreground">Eman&rsquo;s pick</span>}</span></label>)}
          </fieldset>
        ) : (
          <div className="relative overflow-x-auto rounded-lg border bg-muted/50" role="region" aria-label="Proposed change" tabIndex={0}>
            <pre className="min-w-max py-2 font-mono text-xs leading-6">{DIFF.map(([sign, line], i) => (
              <div key={i} className={cn("px-3", sign === "+" && "bg-success-surface text-success", sign === "-" && "bg-danger-surface text-danger line-through decoration-danger/50")}><span aria-hidden="true" className="mr-3 select-none">{sign}</span><span className="sr-only">{sign === "+" ? "Added: " : sign === "-" ? "Removed: " : ""}</span>{line}</div>
            ))}</pre>
          </div>
        )}
        {mode === "changes" && <label className="grid gap-1.5 text-sm font-medium">What should change?<textarea className="min-h-20 rounded-lg border border-input bg-card p-2.5 text-sm font-normal" placeholder="For example: also stop registration 30 minutes before the event starts." /></label>}
        {mode === "reassign" && <label className="grid gap-1.5 text-sm font-medium">Give this task to<select className="h-10 rounded-lg border border-input bg-card px-2.5 text-sm font-normal"><option>Sana Iqbal, person</option><option>Haris Malik, person</option><option>Scaffold-3, agent, supervised by Sana Iqbal</option></select></label>}
        <div className="flex flex-wrap gap-2">
          {mode === "idle" ? <>
            <Button variant="lime" onClick={() => { setDone("approved"); onDecide("approved"); }}><CircleCheck />Approve{isCopy ? ` option ${choice + 1}` : ""}</Button>
            <Button variant="outline" onClick={() => setMode("changes")}>Request changes</Button>
            <Button variant="ghost" onClick={() => setMode("reassign")}>Reassign</Button>
          </> : <>
            <Button onClick={() => { const d = mode === "changes" ? "changes" : "reassigned"; setDone(d); onDecide(d); }}><Send />{mode === "changes" ? "Send notes" : "Reassign"}</Button>
            <Button variant="ghost" onClick={() => setMode("idle")}>Cancel</Button>
          </>}
        </div>
      </div>
    </article>
  );
}

export function Chat({ messages = THREAD, compact }: { messages?: Message[]; compact?: boolean }) {
  const [list, setList] = useState(messages), [draft, setDraft] = useState(""), end = useRef<HTMLLIElement>(null);
  useEffect(() => { if (list.length > messages.length) end.current?.scrollIntoView({ block: "nearest" }); }, [list, messages.length]);
  return (
    <div className="grid gap-3">
      <ol aria-label="Messages" className={cn("grid gap-4 overflow-y-auto", compact ? "max-h-[420px]" : "")}>
        {list.map((m, i) => m.kind === "event" ? (
          <li key={i} className="flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" />{m.text}<span className="h-px flex-1 bg-border" /></li>
        ) : (
          <li key={i} className="flex gap-3">
            <Avatar name={m.from} agent={m.agent} size={32} />
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-baseline gap-x-2 text-sm"><span className={cn("font-medium", m.agent && "font-mono text-[0.8125rem]")}>{m.from}</span>{m.agent && <span className="rounded border px-1 font-mono text-[10px] tracking-wide text-muted-foreground uppercase">Agent v{m.version}</span>}<span className="text-xs text-muted-foreground">{m.at}</span></p>
              <p className={cn("mt-1 text-sm leading-relaxed break-words", m.agent && "rounded-lg border border-dashed bg-muted/60 px-3 py-2 font-mono text-[0.8125rem]")}>{m.text}</p>
            </div>
          </li>
        ))}
        <li ref={end} aria-hidden="true" />
      </ol>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (!draft.trim()) return; setList((l) => [...l, { from: "Areeba Khan", at: "Now", text: draft.trim() }]); setDraft(""); }}>
        <label className="sr-only" htmlFor="chat-draft">Message</label>
        <input id="chat-draft" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Write to the team. Agents read this thread too." className="h-10 min-w-0 flex-1 rounded-lg border border-input bg-card px-3 text-sm" />
        <Button type="submit" aria-label="Send message"><Send /></Button>
      </form>
    </div>
  );
}

function useOnline() {
  const [online, setOnline] = useState(true);
  useEffect(() => { const up = () => setOnline(true), down = () => setOnline(false); setOnline(navigator.onLine); addEventListener("online", up); addEventListener("offline", down); return () => { removeEventListener("online", up); removeEventListener("offline", down); }; }, []);
  return online;
}

export function Workspace({ fail }: { fail?: boolean }) {
  const [tasks, setTasks] = useState(TASKS), [view, setView] = useState<"board" | "timeline" | "chat">("board"), [open, setOpen] = useState<string>();
  const online = useOnline(), waiting = TASKS.filter((t) => t.status === "review");
  const decide = (id: string, d: string) => setTasks((list) => list.map((t) => t.id === id ? { ...t, status: d === "approved" ? "done" : "doing" } : t));
  const picked = tasks.find((t) => t.id === open);
  return (
    <MotionConfig reducedMotion="user">
      {!online && <div role="status" className="mb-4 flex items-center gap-2 rounded-lg bg-warning-surface px-4 py-3 text-sm text-warning"><WifiOff className="size-4" aria-hidden="true" />You are offline. Agent runs continue on the server; approvals wait until you reconnect.</div>}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="grid min-w-0 content-start gap-6">
          <section aria-labelledby="waiting" className="min-w-0">
            <h2 id="waiting" className="mb-3 flex items-center gap-2 text-[0.9375rem] font-semibold">Waiting for your approval <Mono className="rounded-md bg-lime px-1.5 text-xs text-lime-ink">{waiting.length}</Mono></h2>
            <p className="mb-3 text-sm text-muted-foreground">Nothing an agent produces counts as delivered until you approve it.</p>
            <div className="grid min-w-0 gap-3">{waiting.map((t) => <ApprovalGate key={t.id} t={t} onDecide={(d) => decide(t.id, d)} />)}</div>
          </section>
        </div>
        <aside className="grid content-start gap-5" aria-label="Project status">
          <AgentRunPanel fail={fail} />
          <section className="rounded-xl border bg-card p-4"><CostMeter label="Project spend" estimate={PROJECT.estimate} spent={PROJECT.spent} budget={PROJECT.budget} /></section>
          <section aria-labelledby="ms" className="rounded-xl border bg-card">
            <h2 id="ms" className="border-b px-4 py-3 text-sm font-semibold">Milestones and escrow</h2>
            <ol className="divide-y">{PROJECT.milestones.map((m) => (
              <li key={m.n} className="flex items-center justify-between gap-3 px-4 py-3 text-sm"><span><span className="block font-medium">{m.n}. {m.title}</span><span className="text-xs text-muted-foreground">Due {m.due}</span></span>
                <span className="grid justify-items-end gap-1"><Mono>{rupees(m.amount)}</Mono><span className={cn("inline-flex h-5 items-center rounded px-1.5 text-[11px] font-medium", m.escrow === "Released" ? "bg-success-surface text-success" : m.escrow === "In escrow" ? "bg-info-surface text-info" : "bg-muted text-muted-foreground")}>{m.escrow}</span></span></li>
            ))}</ol>
            <div className="border-t p-3"><a href={`/checkout/${PROJECT.id}`} className="flex h-9 items-center justify-center rounded-md border text-sm font-medium hover:bg-muted">Fund milestone 3</a></div>
          </section>
          <section aria-labelledby="files" className="rounded-xl border bg-card">
            <h2 id="files" className="border-b px-4 py-3 text-sm font-semibold">Files and deliverables</h2>
            <ul className="divide-y text-sm">{[["Interface review build", "Approved by you, 9 Jan", true], ["Event page designs.fig", "Approved by you, 8 Jan", true], ["Registration change, KX-103", "Waiting for your approval", false]].map(([n, s, ok]) => (
              <li key={String(n)} className="flex items-center gap-3 px-4 py-3"><FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" /><span className="min-w-0 flex-1"><span className="block truncate font-medium">{n}</span><span className="text-xs text-muted-foreground">{s}</span></span>{ok ? <CircleCheck className="size-4 text-success" aria-label="Approved" /> : <TriangleAlert className="size-4 text-warning" aria-label="Not approved yet" />}</li>
            ))}</ul>
          </section>
        </aside>
      </div>
      <div className="mt-8">
        <section aria-label="Tasks" className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div role="tablist" aria-label="Task view" className="inline-flex rounded-lg border bg-card p-0.5">
              {([["board", "Board"], ["timeline", "Timeline"], ["chat", "Discussion"]] as const).map(([k, l]) => (
                <button key={k} role="tab" type="button" aria-selected={view === k} aria-controls="task-view" onClick={() => setView(k)} className={cn("h-9 rounded-md px-3 text-sm font-medium transition-colors duration-150", view === k ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground")}>{l}</button>
              ))}
            </div>
            <p className="flex items-center gap-4 text-xs text-muted-foreground"><span className="flex items-center gap-1.5"><Avatar name="Person" size={16} />Person</span><span className="flex items-center gap-1.5"><Avatar name="Agent" agent size={16} />Agent</span></p>
          </div>
          <div id="task-view" role="tabpanel">
            {view === "board" ? <LayoutGroup><Board tasks={tasks} open={setOpen} selected={open} /></LayoutGroup> : view === "timeline" ? <Timeline tasks={tasks} open={setOpen} /> : <div className="rounded-xl border bg-card p-4"><Chat /></div>}
          </div>
          {picked && (
            <div role="region" aria-label={`Task ${picked.id}`} className="mt-4 grid gap-3 rounded-xl border bg-card p-4 text-sm sm:grid-cols-[1fr_auto]">
              <div className="grid gap-2"><p className="font-medium"><Mono className="mr-2 text-muted-foreground">{picked.id}</Mono>{picked.title}</p>
                <Worker name={picked.assignee.name} agent={picked.assignee.agent} version={picked.assignee.version} supervisor={picked.assignee.supervisor} size={28} />
                <p className="text-muted-foreground"><Clock className="mr-1 inline size-3.5" aria-hidden="true" />Due {picked.due}. Estimate {rupees(picked.estimate[0])} to {rupees(picked.estimate[1])}{picked.cost ? `, spent ${rupees(picked.cost)}` : ""}.</p></div>
              <Button variant="ghost" size="sm" onClick={() => setOpen(undefined)}>Close</Button>
            </div>
          )}
        </section>
      </div>
    </MotionConfig>
  );
}

