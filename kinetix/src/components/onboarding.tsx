"use client";
import Link from "next/link";
import { useState } from "react";
import { Avatar, Stepper } from "@/components/system";
import { Button, buttonVariants } from "@/components/ui/button";
import { AGENTS } from "@/lib/demo";
import { cn } from "@/lib/utils";

const FLOWS = {
  Freelancer: ["Your role", "Skills", "Portfolio", "Agents you use", "Done"],
  Client: ["Your role", "First project", "How you review", "Done"],
} as const;
type Role = keyof typeof FLOWS;
const input = "h-10 w-full rounded-lg border border-input bg-card px-3 text-sm";

/** A short guided setup. Saving the role profile happens on the real profile page at the end. */
export function Onboarding({ start }: { start?: Role }) {
  const [role, setRole] = useState<Role>(start ?? "Client"), [step, setStep] = useState(0), [skills, setSkills] = useState("React, Next.js, PostgreSQL");
  const [agents, setAgents] = useState<string[]>(["scaffold-3"]), [review, setReview] = useState("every");
  const flow = FLOWS[role], last = step === flow.length - 1;
  return (
    <div className="grid gap-8">
      <Stepper label="Setup progress" steps={flow.map((label, i) => ({ label, state: i < step ? "done" : i === step ? "current" : "todo" }))} />
      <section aria-labelledby="step" className="grid gap-5 rounded-2xl border bg-card p-6">
        <h2 id="step" className="text-xl font-semibold">{flow[step]}</h2>
        {step === 0 && <fieldset className="grid gap-3 sm:grid-cols-2"><legend className="sr-only">Choose your role</legend>
          {(Object.keys(FLOWS) as Role[]).map((r) => <label key={r} className={cn("grid cursor-pointer gap-1 rounded-xl border p-4", role === r && "border-foreground ring-1 ring-foreground")}><span className="flex items-center justify-between"><span className="font-medium">{r === "Client" ? "I want something built" : "I sell my work"}</span><input type="radio" name="role" checked={role === r} onChange={() => setRole(r)} className="size-4 accent-foreground" aria-label={r} /></span><span className="text-sm text-muted-foreground">{r === "Client" ? "Describe a result, approve the plan and every delivery." : "Offer services, and add the agents you supervise to your packages."}</span></label>)}
        </fieldset>}
        {role === "Freelancer" && step === 1 && <label className="grid gap-1.5 text-sm font-medium">Your main skills<input className={input} value={skills} onChange={(e) => setSkills(e.target.value)} /><span className="text-xs font-normal text-muted-foreground">Separate skills with commas. Matching compares these with each project.</span></label>}
        {role === "Freelancer" && step === 2 && <div className="grid gap-4"><label className="grid gap-1.5 text-sm font-medium">Portfolio link<input className={input} type="url" placeholder="https://" /></label><label className="grid gap-1.5 text-sm font-medium">One project you are proud of<textarea className="min-h-24 rounded-lg border border-input bg-card p-3 text-sm" placeholder="What you built, for whom, and what changed for them." /></label></div>}
        {role === "Freelancer" && step === 3 && <fieldset className="grid gap-2"><legend className="mb-2 text-sm text-muted-foreground">Agents you supervise appear on your profile and in your packages. You stay responsible for their output.</legend>
          {AGENTS.map((a) => <label key={a.slug} className="flex cursor-pointer items-center gap-3 rounded-lg border p-3"><input type="checkbox" checked={agents.includes(a.slug)} onChange={() => setAgents((l) => l.includes(a.slug) ? l.filter((x) => x !== a.slug) : [...l, a.slug])} className="size-4 accent-foreground" /><Avatar name={a.name} agent size={30} /><span className="min-w-0"><span className="block font-mono text-sm font-medium">{a.name}</span><span className="block text-sm text-muted-foreground">{a.does}</span></span></label>)}
        </fieldset>}
        {role === "Client" && step === 1 && <label className="grid gap-1.5 text-sm font-medium">What would you like built first?<textarea className="min-h-24 rounded-lg border border-input bg-card p-3 text-sm" placeholder="A sentence is enough. You can change it later." /></label>}
        {role === "Client" && step === 2 && <fieldset className="grid gap-2"><legend className="mb-2 text-sm text-muted-foreground">Agent work always waits for a person. Choose how much of it you see.</legend>
          {[["every", "I approve every agent delivery", "Most control. You see each change."], ["milestone", "The freelancer approves tasks; I accept milestones", "Fewer requests. You still accept every milestone before money moves."]].map(([v, t, d]) => <label key={v} className={cn("flex cursor-pointer gap-3 rounded-lg border p-3", review === v && "border-foreground")}><input type="radio" name="review" checked={review === v} onChange={() => setReview(v)} className="mt-1 accent-foreground" /><span><span className="block text-sm font-medium">{t}</span><span className="text-sm text-muted-foreground">{d}</span></span></label>)}
        </fieldset>}
        {last && <div className="grid gap-3"><p className="text-muted-foreground">{role === "Client" ? "Next, complete your Client profile and request mock identity approval. Then post your first project." : "Next, activate your Freelancer role on your profile and request mock identity approval. Matching starts after that."}</p>
          <div className="flex flex-wrap gap-2"><Link href="/profile" className={buttonVariants({ variant: "lime" })}>Complete your profile</Link><Link href="/dashboard" className={buttonVariants({ variant: "outline" })}>Go to the dashboard</Link></div></div>}
      </section>
      {!last && <div className="flex justify-between gap-3"><Button variant="ghost" disabled={step === 0} onClick={() => setStep((s) => s - 1)}>Back</Button><Button onClick={() => setStep((s) => s + 1)}>Continue</Button></div>}
    </div>
  );
}
