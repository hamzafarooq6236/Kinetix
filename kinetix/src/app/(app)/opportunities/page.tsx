import type { Metadata } from "next";
import Link from "next/link";
import { Empty, PageHead, Panel, Tag } from "@/components/kit";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { day, rupees } from "@/lib/format";
import { requireMember } from "@/lib/session";
import { opportunities } from "@/server/matching-service";
import { CATEGORIES } from "@/server/rules/scoping";

export const metadata: Metadata = { title: "Matched opportunities" };
type Opportunity = Awaited<ReturnType<typeof opportunities>>["items"][number];

const Item = ({ p }: { p: Opportunity }) => (
  <li className="px-5 py-5">
    <details>
      <summary className="flex cursor-pointer flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1 basis-56">
          <h3 className="text-[15px] font-bold break-words">{p.title}</h3>
          <p className="mt-1 text-[13px] text-muted-foreground">{p.category}. {rupees(p.budget)}. Due {day(p.deadline)}.</p>
          <div className="mt-2 flex flex-wrap gap-1.5">{p.skills.map((s) => <span key={s} className="rounded border px-2 py-0.5 text-[11px]">{s}</span>)}</div>
          <span className="mt-2 block text-[13px] text-primary underline">Project details</span>
        </div>
        <div className="grid gap-1.5 sm:justify-items-end">
          <Tag tone={p.invited ? "ok" : "info"}>{p.invited ? "Invitation" : "Matched"}</Tag>
          <span className="text-xs font-semibold">{p.creditCost ? "1 credit to propose" : "No credit needed"}</span>
          {p.score !== null && <span className="text-xs text-muted-foreground">Match {p.score} / 100</span>}
        </div>
      </summary>
      <div className="mt-4 grid gap-3 border-t pt-4 text-sm leading-relaxed break-words">
        <p className="whitespace-pre-line">{p.goals}</p>
        {p.explanation && <p className="text-muted-foreground">Why it fits: {p.explanation}</p>}
        <div><strong>Deliverables</strong><ul className="ml-5 list-disc">{p.deliverables.split("\n").filter((d) => d.trim()).map((d, i) => <li key={i}>{d}</li>)}</ul></div>
        <div><strong>Milestones</strong><ul className="ml-5 list-disc">{p.milestones.map((m, i) => <li key={i}>{m.title}, {rupees(m.amount)}, {day(m.date)}: {m.criteria}</li>)}</ul></div>
      </div>
    </details>
  </li>
);

export default async function Opportunities({ searchParams }: { searchParams: Promise<{ q?: string; category?: string; invited?: string }> }) {
  const a = await requireMember(), feed = await opportunities(a.id);
  const { q = "", category = "", invited = "" } = await searchParams, term = String(q).trim().toLowerCase();
  const items = feed.items.filter((p) => (!category || p.category === category) && (!invited || p.invited) && `${p.title} ${p.goals} ${p.skills.join(" ")}`.toLowerCase().includes(term));
  const head = <PageHead title="Matched opportunities" sub="Published projects that fit your verified profile." />;
  if (!feed.eligible) return <>{head}<Panel title="Verification"><Empty title="Complete verification to see matches" action={<Link href="/profile" className={buttonVariants()}>Open your profile</Link>}>You need an active account with a complete Freelancer profile, a confirmed email and an approved mock identity.</Empty></Panel></>;
  return (
    <>
      {head}
      <form role="search" className="mb-5 grid gap-3 lg:grid-cols-[1fr_220px_200px_auto]">
        <Input name="q" type="search" defaultValue={q} placeholder="Search matched projects" aria-label="Search matched projects" className="bg-card" />
        <NativeSelect name="category" defaultValue={category} aria-label="Work category" className="bg-card">
          <NativeSelectOption value="">All categories</NativeSelectOption>
          {CATEGORIES.map((c) => <NativeSelectOption key={c} value={c}>{c}</NativeSelectOption>)}
        </NativeSelect>
        <NativeSelect name="invited" defaultValue={invited} aria-label="Invitation" className="bg-card">
          <NativeSelectOption value="">All eligible</NativeSelectOption>
          <NativeSelectOption value="1">Invitations only</NativeSelectOption>
        </NativeSelect>
        <Button type="submit" variant="outline">Apply filters</Button>
      </form>
      <Panel title={`${items.length} ${items.length === 1 ? "project" : "projects"}`} flush>
        {items.length
          ? <ul className="divide-y">{items.map((p) => <Item key={p.id} p={p} />)}</ul>
          : <Empty title={feed.items.length ? "No project fits these filters" : "No matching project right now"}>{feed.items.length ? "Change the filters to see more." : "Keep your skills and availability current. New projects appear here after a Client runs matching."}</Empty>}
      </Panel>
    </>
  );
}
