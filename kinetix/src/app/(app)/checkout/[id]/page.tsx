import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FundMilestone } from "@/components/checkout";
import { PageHead } from "@/components/kit";
import { Mono, SampleBadge, Worker } from "@/components/system";
import { PROJECT, TASKS } from "@/lib/demo";
import { rupees } from "@/lib/format";
import { requireAccount } from "@/lib/session";

export const metadata: Metadata = { title: "Fund a milestone" };
const TERMS = [
  ["Held until you accept", "The money stays in escrow while the milestone is worked on. It is released only when you accept the milestone."],
  ["One milestone at a time", "Each milestone is funded on its own, before work on it starts. Nothing later is charged now."],
  ["Concerns freeze the money", "If you raise a concern, all unsettled escrow on the project is held until an administrator decides and records the reason."],
  ["Agents stop at the cap", "Agent compute is part of the milestone. A run that would go past the cap stops and asks before spending more."],
];

export default async function Checkout({ params }: { params: Promise<{ id: string }> }) {
  await requireAccount();
  if ((await params).id !== PROJECT.id) notFound();
  const m = PROJECT.milestones[2], tasks = TASKS.filter((t) => t.milestone === 3);
  return <>
    <PageHead title={`Fund milestone ${m.n}: ${m.title}`} sub={`${PROJECT.title}. Due ${m.due}.`} badge={<SampleBadge />} />
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_400px]">
      <div className="grid gap-8">
        <section aria-labelledby="inc"><h2 id="inc" className="font-semibold">What this milestone pays for</h2>
          <ul className="mt-3 divide-y rounded-xl border bg-card">{tasks.map((t) => <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 p-4"><span className="grid gap-1.5"><span className="text-sm font-medium"><Mono className="mr-2 text-muted-foreground">{t.id}</Mono>{t.title}</span><Worker name={t.assignee.name} agent={t.assignee.agent} supervisor={t.assignee.supervisor} size={24} /></span><Mono className="text-sm text-muted-foreground">up to {rupees(t.estimate[1])}</Mono></li>)}
            <li className="flex items-center justify-between gap-3 p-4 text-sm"><span>Launch support and fixes, Sana Iqbal</span><Mono className="text-muted-foreground">the rest</Mono></li></ul></section>
        <section aria-labelledby="terms"><h2 id="terms" className="font-semibold">Refunds and guarantees</h2>
          <dl className="mt-3 grid gap-4 sm:grid-cols-2">{TERMS.map(([t, d]) => <div key={t}><dt className="text-sm font-medium">{t}</dt><dd className="mt-1 text-sm leading-relaxed text-muted-foreground">{d}</dd></div>)}</dl></section>
      </div>
      <FundMilestone base={m.amount} human={18800} compute={1200} title={`milestone ${m.n}`} />
    </div>
  </>;
}
