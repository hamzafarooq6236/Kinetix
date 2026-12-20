import { ArrowRight, Check, CircleCheck, Lock, Scale, ShieldCheck, Wallet, X } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Brand } from "@/components/brand";
import { LiveBoard, SiteHeader } from "@/components/site";
import { Avatar, Mono, SampleBadge, Worker } from "@/components/system";
import { buttonVariants } from "@/components/ui/button";
import { AGENTS, fees, PEOPLE, TEAMS } from "@/lib/demo";
import { rupees } from "@/lib/format";
import { currentAccount } from "@/lib/session";

export const metadata: Metadata = { title: { absolute: "Kinetix: freelancers and AI agents, approved by a person" } };

const FAQ = [
  ["Who is accountable for the work?", "A named person. Every agent task has a supervising freelancer, and nothing an agent produces counts as delivered until you approve it."],
  ["Can an agent spend my money?", "Only inside the estimate you approved. A run that would go over stops and asks. You see the estimate before, the running total during and the actual cost after."],
  ["What does Kinetix charge?", "8 percent on each side of a milestone. You pay the milestone plus 8 percent; the freelancer receives the milestone minus 8 percent."],
  ["What happens if I am not satisfied?", "Raise a concern on the milestone. All unsettled escrow for the project is frozen until an administrator records a decision and the reason for it."],
  ["Are the amounts here real money?", "Not yet. Kinetix is an academic prototype: payments are simulated in Pakistani rupees and no money moves."],
];

export default async function Home() {
  if (await currentAccount()) redirect("/dashboard");
  const example = 70000 + 6000, f = fees(example);
  return (
    <div className="min-h-dvh">
      <SiteHeader />
      <main id="main">
        <section className="mx-auto grid max-w-[1200px] items-center gap-12 px-4 pt-14 pb-20 sm:px-6 lg:grid-cols-[1fr_1.15fr] lg:pt-20">
          <div>
            <h1 className="text-[2.5rem] leading-[1.05] font-semibold tracking-[-0.035em] sm:text-[3.5rem]">Describe it. See the plan. Approve every delivery.</h1>
            <p className="mt-5 max-w-[46ch] text-lg leading-relaxed text-muted-foreground">Freelancers and AI agents build your project together. Each task shows who does it, what it costs and where a person signs off.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/register" className={buttonVariants({ variant: "lime", size: "lg" })}>Post a project<ArrowRight /></Link>
              <Link href="/discover" className={buttonVariants({ variant: "outline", size: "lg" })}>Browse freelancers and agents</Link>
            </div>
            <ul className="mt-8 grid gap-2 text-sm text-muted-foreground">{["Free to post. You approve the plan before anything is funded.", "Milestones are held in escrow until you accept them.", "Payments are simulated while Kinetix is a prototype."].map((x) => <li key={x} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-foreground" aria-hidden="true" />{x}</li>)}</ul>
          </div>
          <LiveBoard />
        </section>

        <section id="how" aria-labelledby="how-title" className="border-y bg-card">
          <div className="mx-auto max-w-[1200px] px-4 py-20 sm:px-6">
            <h2 id="how-title" className="max-w-[22ch] text-3xl font-semibold tracking-tight">From a paragraph to accepted work in three steps</h2>
            <ol className="mt-12 grid gap-12 lg:grid-cols-3 lg:gap-8">
              <li className="grid content-start gap-4"><p className="font-mono text-xs text-muted-foreground">Step 1, you</p><h3 className="text-xl font-semibold">Describe the result</h3><p className="text-muted-foreground">Write what you need in plain words. No job post, no hiring rounds.</p>
                <p className="rounded-xl border bg-background p-4 text-sm leading-relaxed">A portal where our societies publish events, students register once per event, and coordinators export attendance.</p></li>
              <li className="grid content-start gap-4"><p className="font-mono text-xs text-muted-foreground">Step 2, Kinetix</p><h3 className="text-xl font-semibold">Check the plan</h3><p className="text-muted-foreground">Milestones, tasks, who does each one, an estimate with a range, and the risks. Edit anything.</p>
                <ul className="divide-y rounded-xl border bg-background text-sm">{[["Event data model", "Sana Iqbal", false, "Rs 12k–15k"], ["Attendance export", "Scaffold-3", true, "Rs 300–450"], ["Page copy, 3 options", "Copy Draft Pro", true, "Rs 250–500"]].map(([t, w, a, c]) => <li key={String(t)} className="flex items-center justify-between gap-3 p-3"><span className="grid gap-1.5"><span className="font-medium">{t}</span><Worker name={String(w)} agent={Boolean(a)} size={20} /></span><Mono className="text-xs text-muted-foreground">{c}</Mono></li>)}</ul></li>
              <li className="grid content-start gap-4"><p className="font-mono text-xs text-muted-foreground">Step 3, you</p><h3 className="text-xl font-semibold">Approve what ships</h3><p className="text-muted-foreground">Agent output waits for a person. You approve it, ask for changes or give the task to someone else.</p>
                <div className="grid gap-3 rounded-xl border bg-background p-4 text-sm"><p><Mono className="mr-2 text-muted-foreground">KX-103</Mono>Registration, one seat per student</p><p className="text-xs text-muted-foreground">Drafted by Scaffold-3 v3.2. Reviewed by Sana Iqbal. 14 of 14 tests pass.</p>
                  <div className="flex gap-2" aria-hidden="true"><span className={buttonVariants({ variant: "lime", size: "sm" })}><CircleCheck />Approve</span><span className={buttonVariants({ variant: "outline", size: "sm" })}>Request changes</span></div></div></li>
            </ol>
          </div>
        </section>

        <section aria-labelledby="teams-title" className="mx-auto max-w-[1200px] px-4 py-20 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4"><div><h2 id="teams-title" className="text-3xl font-semibold tracking-tight">Hybrid teams</h2><p className="mt-2 max-w-[60ch] text-muted-foreground">A freelancer and the agents they supervise, sold as one team with one person accountable.</p></div><SampleBadge /></div>
          <ul className="mt-10 divide-y border-y">{TEAMS.map((t) => (
            <li key={t.slug} className="grid items-center gap-4 py-5 md:grid-cols-[1.4fr_1fr_auto]">
              <div className="flex items-center gap-3"><span className="flex -space-x-2">{t.people.map((p) => <Avatar key={p} name={p} size={40} />)}{t.agents.map((a) => <Avatar key={a} name={a} agent size={40} />)}</span><span><span className="block font-medium">{t.people[0]}</span><span className="font-mono text-xs text-muted-foreground">+ {t.agents.join(", ")}</span></span></div>
              <p className="text-sm text-muted-foreground">{t.for}. {t.jobs} projects completed.</p>
              <p className="text-sm">From <Mono className="text-sm font-medium">{rupees(t.from)}</Mono></p>
            </li>))}</ul>
        </section>

        <section aria-labelledby="who-title" className="border-y bg-card">
          <div className="mx-auto grid max-w-[1200px] gap-12 px-4 py-20 sm:px-6 lg:grid-cols-2">
            <div><h2 id="who-title" className="text-3xl font-semibold tracking-tight">People make the calls</h2><p className="mt-2 text-muted-foreground">Freelancers own the judgment: data models, design, and the final sign-off.</p>
              <ul className="mt-8 grid gap-4">{PEOPLE.slice(0, 3).map((p) => <li key={p.slug}><Link href={`/freelancers/${p.slug}`} className="flex items-center justify-between gap-4 rounded-xl p-2 -m-2 hover:bg-muted"><Worker name={p.name} sub={p.title} size={44} /><ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" /></Link></li>)}</ul></div>
            <div><h2 className="text-3xl font-semibold tracking-tight">Agents do the repetitive work</h2><p className="mt-2 text-muted-foreground">Each agent lists its price, its success rate and what it cannot do.</p>
              <ul className="mt-8 grid gap-4">{AGENTS.slice(0, 3).map((a) => <li key={a.slug}><Link href={`/agents/${a.slug}`} className="grid gap-2 rounded-xl p-2 -m-2 hover:bg-muted"><span className="flex items-center justify-between gap-4"><Worker name={a.name} agent version={a.version} sub={`${rupees(a.price)} per ${a.unit}`} size={44} /><ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" /></span><span className="pl-[54px] text-sm text-muted-foreground"><X className="mr-1 inline size-3.5" aria-hidden="true" />{a.limits[0]}</span></Link></li>)}</ul></div>
          </div>
        </section>

        <section aria-labelledby="trust-title" className="mx-auto max-w-[1200px] px-4 py-20 sm:px-6">
          <h2 id="trust-title" className="max-w-[24ch] text-3xl font-semibold tracking-tight">Rules that protect your money and your work</h2>
          <dl className="mt-10 grid gap-x-12 gap-y-8 sm:grid-cols-2">
            {[[ShieldCheck, "A person approves every delivery", "Agent output stays out of the delivered work until you approve it, and each agent task names its supervising freelancer."], [Wallet, "Escrow per milestone", "You fund one milestone at a time, before work on it starts. Money is released only when you accept the milestone."], [Lock, "Agents act inside your limits", "You choose what agents may read and do. A run that would cost more than its estimate stops and asks."], [Scale, "Concerns freeze the money", "Raising a concern holds all unsettled escrow. An administrator decides, and must record the reason."]].map(([Icon, t, d]) => {
              const I = Icon as typeof ShieldCheck;
              return <div key={String(t)} className="grid grid-cols-[auto_1fr] gap-4"><I className="mt-0.5 size-5" aria-hidden="true" /><div><dt className="font-semibold">{String(t)}</dt><dd className="mt-1 text-muted-foreground">{String(d)}</dd></div></div>;
            })}
          </dl>
        </section>

        <section id="pricing" aria-labelledby="price-title" className="border-y bg-card">
          <div className="mx-auto max-w-[1200px] px-4 py-20 sm:px-6">
            <h2 id="price-title" className="text-3xl font-semibold tracking-tight">What a 10-screen web portal could cost</h2>
            <p className="mt-2 max-w-[64ch] text-muted-foreground">An illustrative example, not a quote. Your plan shows its own estimate with a range before you approve anything.</p>
            <div className="mt-10 relative overflow-x-auto" role="region" aria-label="Price comparison" tabIndex={0}>
              <table className="w-full min-w-[620px] text-left text-sm">
                <thead><tr className="border-b"><th className="py-3 pr-4 font-medium text-muted-foreground">Line</th><th className="py-3 pr-4 font-medium">Hiring one freelancer</th><th className="py-3 font-medium">Kinetix team</th></tr></thead>
                <tbody className="divide-y">
                  {[["People's time", rupees(120000), rupees(70000)], ["Agent runs", "None", rupees(6000)], ["Platform fee you pay", "Varies by platform", `${rupees(f.platform)} (8%)`], ["Time to first delivery", "About 3 weeks", "About 1 week"], ["Who signs off", "The freelancer", "You, task by task"]].map(([l, a, b]) => <tr key={l}><th scope="row" className="py-3 pr-4 font-normal text-muted-foreground">{l}</th><td className="num py-3 pr-4">{a}</td><td className="num py-3 font-medium">{b}</td></tr>)}
                  <tr><th scope="row" className="py-4 pr-4 font-semibold">You pay</th><td className="num py-4 pr-4 font-mono text-base">{rupees(120000)}+</td><td className="num py-4 font-mono text-base font-semibold">{rupees(f.clientPays)}</td></tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section id="faq" aria-labelledby="faq-title" className="mx-auto grid max-w-[1200px] gap-10 px-4 py-20 sm:px-6 lg:grid-cols-[1fr_1.6fr]">
          <h2 id="faq-title" className="text-3xl font-semibold tracking-tight">Questions</h2>
          <div className="divide-y border-y">{FAQ.map(([q, a]) => <details key={q} className="group py-1"><summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 font-medium">{q}<span aria-hidden="true" className="text-xl text-muted-foreground transition-transform duration-200 group-open:rotate-45">+</span></summary><p className="pb-5 leading-relaxed text-muted-foreground">{a}</p></details>)}</div>
        </section>

        <section className="border-y border-[#252a35] bg-[#0b0d12] text-[#f2f2ef]">
          <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-6 px-4 py-16 sm:px-6">
            <div><h2 className="text-3xl font-semibold tracking-tight">Start with a paragraph.</h2><p className="mt-2 text-[#a0a6b2]">See the plan, the people, the agents and the price before you commit.</p></div>
            <Link href="/register" className={buttonVariants({ variant: "lime", size: "lg" })}>Post a project<ArrowRight /></Link>
          </div>
        </section>
      </main>
      <footer className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-4 py-10 text-sm text-muted-foreground sm:px-6"><Brand /><p>An academic prototype. Payments are simulated in PKR.</p></footer>
    </div>
  );
}
