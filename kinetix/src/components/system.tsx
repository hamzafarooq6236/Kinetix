import { Bot, Check, FlaskConical, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { initials, rupees } from "@/lib/format";
import { cn } from "@/lib/utils";

/** People are round. Agents are rounded squares with a glyph and a mono label, so the difference never relies on colour. */
export function Avatar({ name, agent, size = 36 }: { name: string; agent?: boolean; size?: number }) {
  const style = { width: size, height: size, fontSize: Math.round(size * 0.36) };
  if (!agent) return <span aria-hidden="true" style={style} className="grid shrink-0 place-items-center rounded-full bg-muted font-semibold text-foreground ring-1 ring-border">{initials(name)}</span>;
  if (size < 28) return <span aria-hidden="true" style={style} className="grid shrink-0 place-items-center rounded-[28%] bg-foreground text-lime"><Bot className="size-[62%]" strokeWidth={2.2} /></span>;
  return (
    <span aria-hidden="true" style={style} className="relative grid shrink-0 place-items-center rounded-[28%] bg-foreground font-mono font-medium text-background">
      {name.replace(/[^A-Za-z0-9]/g, "").slice(0, 2).toUpperCase()}
      <span className="absolute -right-1 -bottom-1 grid size-[45%] min-h-3.5 min-w-3.5 place-items-center rounded-[30%] bg-lime text-lime-ink ring-2 ring-card"><Bot className="size-[70%]" strokeWidth={2.4} /></span>
    </span>
  );
}

export const AgentLabel = ({ version }: { version?: string }) => (
  <span className="inline-flex h-5 items-center gap-1 rounded border border-border px-1.5 font-mono text-[11px] font-medium tracking-wide text-muted-foreground uppercase">Agent{version && <span className="normal-case">v{version}</span>}</span>
);

/** One line that names who does the work. `sub` is the role, skill or task. */
export function Worker({ name, agent, version, sub, size = 36, supervisor }: { name: string; agent?: boolean; version?: string; sub?: ReactNode; size?: number; supervisor?: string }) {
  const small = size < 30;
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <Avatar name={name} agent={agent} size={size} />
      <span className="min-w-0">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className={cn("font-medium whitespace-nowrap", small ? "text-[0.8125rem]" : "", agent && (small ? "font-mono text-xs" : "font-mono text-[0.875rem]"))}>{name}</span>
          {agent && <AgentLabel version={version} />}
          <span className="sr-only">{agent ? ", AI agent" : ", person"}</span>
        </span>
        {(sub || supervisor) && <span className={cn("block text-muted-foreground", small ? "text-xs" : "text-sm")}>{sub}{supervisor && <>{sub && ". "}Supervised by {supervisor}</>}</span>}
      </span>
    </span>
  );
}

/** Estimate before, running total during, actual after. The bar is spend against the budget, never a decoration. */
export function CostMeter({ label = "Cost", estimate, spent, budget, state = "running" }: { label?: string; estimate: [number, number]; spent: number; budget: number; state?: "estimate" | "running" | "final" }) {
  const share = Math.min(1, spent / budget), over = spent > estimate[1];
  return (
    <div className="grid gap-2">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="flex flex-wrap items-baseline gap-x-2"><strong className="num font-mono text-2xl font-semibold tracking-tight whitespace-nowrap">{rupees(spent)}</strong><span className="text-sm text-muted-foreground">{state === "estimate" ? "estimated" : state === "final" ? "actual" : "so far"} of {rupees(budget)} budget</span></p>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted" role="meter" aria-valuemin={0} aria-valuemax={budget} aria-valuenow={spent} aria-label={`${label}: ${rupees(spent)} of ${rupees(budget)}`}>
        <div className={cn("h-full rounded-full transition-[width] duration-250 ease-out", over ? "bg-warning" : "bg-foreground")} style={{ width: `${share * 100}%` }} />
      </div>
      <p className="font-mono text-xs text-muted-foreground">Estimate {estimate[0] === estimate[1] ? rupees(estimate[0]) : `${rupees(estimate[0])} to ${rupees(estimate[1])}`}</p>
      {over && <p className="text-xs font-medium text-warning">Above the estimate. Nothing more runs without your approval.</p>}
    </div>
  );
}

export type Step = { label: string; state: "done" | "current" | "todo" };
export function Stepper({ steps, label }: { steps: Step[]; label: string }) {
  return (
    <ol aria-label={label} className="flex flex-wrap items-center gap-x-1 gap-y-2 text-sm">
      {steps.map((s, i) => (
        <li key={s.label} aria-current={s.state === "current" ? "step" : undefined} className="flex items-center gap-1">
          <span className={cn("flex h-8 items-center gap-2 rounded-full px-3", s.state === "current" ? "bg-foreground text-background" : s.state === "done" ? "text-foreground" : "text-muted-foreground")}>
            <span className={cn("grid size-5 place-items-center rounded-full font-mono text-[11px]", s.state === "done" ? "bg-lime text-lime-ink" : s.state === "current" ? "bg-background text-foreground" : "ring-1 ring-input")}>{s.state === "done" ? <Check className="size-3" strokeWidth={3} aria-hidden="true" /> : i + 1}</span>
            {s.label}<span className="sr-only">{s.state === "done" ? ", done" : s.state === "current" ? ", current step" : ""}</span>
          </span>
          {i < steps.length - 1 && <span aria-hidden="true" className="h-px w-4 bg-border" />}
        </li>
      ))}
    </ol>
  );
}

export function EmptyState({ icon: Icon, title, children, action }: { icon?: LucideIcon; title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="grid justify-items-center gap-3 px-6 py-12 text-center">
      {Icon && <span className="grid size-11 place-items-center rounded-xl border bg-muted"><Icon className="size-5 text-muted-foreground" aria-hidden="true" /></span>}
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="max-w-md text-sm leading-relaxed text-muted-foreground">{children}</p>
      {action}
    </div>
  );
}

/** Marks screens that show demonstration records rather than this account's data. */
export const SampleBadge = ({ className }: { className?: string }) => (
  <span title="These records are demonstration data, not from your account." className={cn("inline-flex h-6 items-center gap-1.5 rounded-md border border-dashed border-input px-2 font-mono text-[11px] text-muted-foreground", className)}>
    <FlaskConical className="size-3" aria-hidden="true" />Sample data
  </span>
);

export const Mono = ({ children, className }: { children: ReactNode; className?: string }) => <span className={cn("num font-mono text-[0.8125rem]", className)}>{children}</span>;
