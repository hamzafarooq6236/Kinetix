"use client";
import { BadgeCheck, Search, Star, X } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Avatar, Mono, Worker } from "@/components/system";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { AGENTS, PEOPLE, SERVICES, TEAMS } from "@/lib/demo";
import { rupees } from "@/lib/format";
import { cn } from "@/lib/utils";

type Item = { key: string; href: string; name: string; agent?: boolean; version?: string; title: string; tags: string[]; price: number; unit: string; rating?: number; jobs: number; response: string; verified: boolean; avatars?: [string, boolean][] };
const ITEMS: Record<"freelancers" | "agents" | "teams" | "services", Item[]> = {
  freelancers: PEOPLE.map((p) => ({ key: p.slug, href: `/freelancers/${p.slug}`, name: p.name, title: p.title, tags: p.skills, price: p.rate, unit: "hour", rating: p.rating, jobs: p.jobs, response: p.response, verified: p.verified })),
  agents: AGENTS.map((a) => ({ key: a.slug, href: `/agents/${a.slug}`, name: a.name, agent: true, version: a.version, title: a.does, tags: a.skills, price: a.price, unit: a.unit, jobs: a.runs, response: `runs in ${a.avgRun}`, verified: true })),
  teams: TEAMS.map((t) => ({ key: t.slug, href: `/freelancers/${PEOPLE.find((p) => p.name === t.people[0])?.slug}`, name: t.name, title: t.for, tags: t.agents, price: t.from, unit: "project", rating: t.rating, jobs: t.jobs, response: "led by a verified freelancer", verified: true, avatars: [...t.people.map((p) => [p, false] as [string, boolean]), ...t.agents.map((a) => [a, true] as [string, boolean])] })),
  services: SERVICES.map((s) => ({ key: s.slug, href: `/freelancers/${PEOPLE.find((p) => p.name === s.by)?.slug}#packages`, name: s.title, title: `By ${s.by} with ${s.agents.join(" and ")}`, tags: s.agents, price: s.from, unit: "package", rating: s.rating, jobs: s.reviews, response: `${s.days} days`, verified: true })),
};
const TABS = [["freelancers", "Freelancers"], ["agents", "Agents"], ["teams", "Hybrid teams"], ["services", "Services"]] as const;
type Tab = (typeof TABS)[number][0];

export function Discover() {
  const [tab, setTab] = useState<Tab>("freelancers"), [q, setQ] = useState(""), [max, setMax] = useState(""), [verified, setVerified] = useState(false), [sort, setSort] = useState("best");
  const [compare, setCompare] = useState<string[]>([]), [open, setOpen] = useState(false);
  const list = useMemo(() => ITEMS[tab].filter((i) => `${i.name} ${i.title} ${i.tags.join(" ")}`.toLowerCase().includes(q.trim().toLowerCase()) && (!max || i.price <= Number(max)) && (!verified || i.verified))
    .sort((a, b) => sort === "price" ? a.price - b.price : sort === "jobs" ? b.jobs - a.jobs : (b.rating ?? 0) - (a.rating ?? 0) || b.jobs - a.jobs), [tab, q, max, verified, sort]);
  const chosen = ITEMS[tab].filter((i) => compare.includes(i.key));
  const toggle = (k: string) => setCompare((c) => c.includes(k) ? c.filter((x) => x !== k) : c.length < 3 ? [...c, k] : c);
  return (
    <div className="grid gap-6">
      <div role="tablist" aria-label="What to browse" className="flex gap-1 relative overflow-x-auto border-b">
        {TABS.map(([k, l]) => <button key={k} role="tab" type="button" aria-selected={tab === k} onClick={() => { setTab(k); setCompare([]); }} className={cn("-mb-px flex min-h-11 shrink-0 items-center gap-2 border-b-2 px-3 text-sm font-medium", tab === k ? "border-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>{l}<Mono className="text-xs text-muted-foreground">{ITEMS[k].length}</Mono></button>)}
      </div>
      <div className="grid gap-3 md:grid-cols-[1fr_180px_170px_auto]" role="search">
        <label className="relative"><span className="sr-only">Search</span><Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" /><input value={q} onChange={(e) => setQ(e.target.value)} type="search" placeholder="Search skills, names or tasks" className="h-10 w-full rounded-lg border border-input bg-card pr-3 pl-9 text-sm" /></label>
        <label className="grid"><span className="sr-only">Maximum price</span><select value={max} onChange={(e) => setMax(e.target.value)} className="h-10 rounded-lg border border-input bg-card px-2.5 text-sm"><option value="">Any price</option><option value="500">Up to Rs 500</option><option value="3500">Up to Rs 3,500</option><option value="50000">Up to Rs 50,000</option></select></label>
        <label className="grid"><span className="sr-only">Sort by</span><select value={sort} onChange={(e) => setSort(e.target.value)} className="h-10 rounded-lg border border-input bg-card px-2.5 text-sm"><option value="best">Best rated</option><option value="jobs">Most completed</option><option value="price">Lowest price</option></select></label>
        <label className="flex h-10 items-center gap-2 text-sm"><input type="checkbox" checked={verified} onChange={(e) => setVerified(e.target.checked)} className="size-4 accent-foreground" />Verified only</label>
      </div>
      <p className="text-sm text-muted-foreground" aria-live="polite">{list.length} {list.length === 1 ? "result" : "results"}{compare.length > 0 && `. ${compare.length} of 3 chosen to compare`}</p>
      {list.length ? (
        <ul className="divide-y rounded-xl border bg-card">{list.map((i) => (
          <li key={i.key} className="grid gap-4 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
            <div className="grid min-w-0 gap-2">
              <div className="flex flex-wrap items-center gap-3">
                {i.avatars ? <span className="flex -space-x-2">{i.avatars.map(([n, a]) => <Avatar key={n} name={n} agent={a} size={36} />)}</span> : <Avatar name={i.name} agent={i.agent} size={40} />}
                <div className="min-w-0"><Link href={i.href} className={cn("font-medium hover:underline", i.agent && "font-mono text-sm")}>{i.name}</Link>{i.agent && <span className="ml-2 rounded border px-1 font-mono text-[10px] tracking-wide text-muted-foreground uppercase">Agent v{i.version}</span>}
                  <p className="text-sm text-muted-foreground">{i.title}</p></div>
              </div>
              <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                {i.rating !== undefined && <span className="flex items-center gap-1 text-foreground"><Star className="size-3.5 fill-current" aria-hidden="true" />{i.rating.toFixed(1)}<span className="sr-only"> out of 5</span></span>}
                <span>{i.agent ? `${i.jobs.toLocaleString("en-PK")} runs` : `${i.jobs} completed`}</span><span>{i.response}</span>
                {i.verified && <span className="flex items-center gap-1"><BadgeCheck className="size-3.5" aria-hidden="true" />{i.agent ? "Listed by Kinetix" : "Identity verified"}</span>}
              </p>
            </div>
            <div className="flex items-center gap-4 sm:justify-end">
              <p className="text-sm"><Mono className="font-medium">{rupees(i.price)}</Mono><span className="text-muted-foreground"> / {i.unit}</span></p>
              <label className="flex h-9 items-center gap-2 rounded-md border px-3 text-sm"><input type="checkbox" checked={compare.includes(i.key)} disabled={!compare.includes(i.key) && compare.length >= 3} onChange={() => toggle(i.key)} className="accent-foreground" />Compare<span className="sr-only"> {i.name}</span></label>
            </div>
          </li>
        ))}</ul>
      ) : <div className="rounded-xl border bg-card px-6 py-12 text-center"><p className="font-medium">Nothing matches these filters</p><p className="mt-1 text-sm text-muted-foreground">Try a shorter search or a higher price limit.</p><Button variant="outline" className="mt-4" onClick={() => { setQ(""); setMax(""); setVerified(false); }}>Clear filters</Button></div>}

      {compare.length > 0 && (
        <div className="sticky bottom-4 z-20 mx-auto flex w-full max-w-xl items-center justify-between gap-3 rounded-xl border bg-card p-3 shadow-[0_12px_32px_-12px_rgb(11_13_18/0.35)]">
          <span className="flex items-center gap-2 text-sm">{chosen.map((c) => <Avatar key={c.key} name={c.name} agent={c.agent} size={28} />)}<span>{compare.length} to compare</span></span>
          <span className="flex gap-2"><Button variant="ghost" size="sm" onClick={() => setCompare([])}><X />Clear</Button><Button size="sm" onClick={() => setOpen(true)} disabled={compare.length < 2}>Compare</Button></span>
        </div>
      )}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto p-5 sm:p-8">
          <SheetTitle className="text-lg font-semibold">Compare {chosen.length}</SheetTitle>
          <SheetDescription>Sample profiles. Prices are simulated PKR.</SheetDescription>
          <div className="relative overflow-x-auto" role="region" aria-label="Comparison" tabIndex={0}>
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead><tr className="border-b"><th className="py-3 pr-4 font-medium text-muted-foreground">Compared</th>{chosen.map((c) => <th key={c.key} className="py-3 pr-4"><Worker name={c.name} agent={c.agent} version={c.version} size={28} /></th>)}</tr></thead>
              <tbody className="divide-y">{([["Price", (c: Item) => `${rupees(c.price)} / ${c.unit}`], ["Rating", (c: Item) => c.rating?.toFixed(1) ?? "Not rated; agents show a success rate"], ["Completed", (c: Item) => c.jobs.toLocaleString("en-PK")], ["Response", (c: Item) => c.response], ["Skills", (c: Item) => c.tags.join(", ")]] as const).map(([l, f]) => <tr key={l}><th scope="row" className="py-3 pr-4 font-normal text-muted-foreground">{l}</th>{chosen.map((c) => <td key={c.key} className="py-3 pr-4">{f(c)}</td>)}</tr>)}</tbody>
            </table>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
