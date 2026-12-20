"use client";
import { Lock } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";

const PERMS: [string, string, boolean, boolean?][] = [
  ["Read project files and the approved plan", "Agents need this to do any task.", true],
  ["Read the project discussion", "Agents can answer questions asked in the thread.", true],
  ["Open changes for review", "Changes go to the supervising freelancer, never straight to you.", true],
  ["Run tests on every change", "QA Sentinel runs the regression suite.", true],
  ["Message you directly", "When off, agents write only in the project thread.", false],
  ["Mark work as delivered", "Always needs a person. This cannot be switched on.", false, true],
];

export function AiPermissions() {
  const [on, setOn] = useState(PERMS.map(([, , v]) => v)), [cap, setCap] = useState("500"), [saved, setSaved] = useState(false);
  return (
    <form className="grid gap-5" onSubmit={(e) => { e.preventDefault(); setSaved(true); }} onChange={() => setSaved(false)}>
      <ul className="divide-y rounded-xl border bg-card">{PERMS.map(([title, hint, , locked], i) => (
        <li key={title} className="flex items-center justify-between gap-4 p-4">
          <label htmlFor={`perm${i}`} className="grid gap-0.5"><span className="flex items-center gap-2 text-sm font-medium">{title}{locked && <Lock className="size-3.5 text-muted-foreground" aria-hidden="true" />}</span><span className="text-sm text-muted-foreground">{hint}</span></label>
          <input id={`perm${i}`} type="checkbox" role="switch" checked={on[i]} disabled={locked} onChange={() => setOn((l) => l.map((v, j) => j === i ? !v : v))}
            className="relative h-6 w-11 shrink-0 cursor-pointer appearance-none rounded-full bg-input transition-colors duration-150 before:absolute before:top-0.5 before:left-0.5 before:size-5 before:rounded-full before:bg-card before:transition-transform before:duration-150 checked:bg-foreground checked:before:translate-x-5 disabled:cursor-not-allowed disabled:opacity-50" />
        </li>))}</ul>
      <label className="grid max-w-md gap-1.5 text-sm font-medium">An agent run may spend without asking, up to
        <select value={cap} onChange={(e) => setCap(e.target.value)} className="h-10 rounded-lg border border-input bg-card px-2.5 font-normal"><option value="0">Nothing, always ask</option><option value="500">Rs 500</option><option value="1500">Rs 1,500</option></select>
        <span className="text-xs font-normal text-muted-foreground">A run that would cost more stops and asks you, whatever this limit.</span></label>
      <div className="flex items-center gap-3"><Button type="submit">Save permissions</Button>{saved && <p role="status" className="text-sm text-success">Saved. Agents follow these rules from their next run.</p>}</div>
    </form>
  );
}
