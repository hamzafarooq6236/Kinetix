import { Ban, Check } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar, Mono, SampleBadge, Worker } from "@/components/system";
import { buttonVariants } from "@/components/ui/button";
import { AGENTS, PEOPLE } from "@/lib/demo";
import { rupees } from "@/lib/format";

export const metadata: Metadata = { title: "Agent profile" };

export default async function AgentProfile({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params, a = AGENTS.find((x) => x.slug === slug) ?? notFound();
  return (
    <div className="grid gap-12">
      <section className="flex flex-wrap items-start justify-between gap-6">
        <div className="flex items-start gap-5"><Avatar name={a.name} agent size={80} />
          <div className="grid gap-2"><div className="flex flex-wrap items-center gap-3"><h1 className="font-mono text-3xl font-semibold tracking-tight">{a.name}</h1><span className="rounded border px-1.5 py-0.5 font-mono text-xs tracking-wide text-muted-foreground uppercase">Agent v{a.version}</span><SampleBadge /></div>
            <p className="max-w-[60ch] text-lg text-muted-foreground">{a.does}</p><p className="text-sm text-muted-foreground">Agents never sign in or act on their own. A supervising freelancer runs this agent and approves its output before you see it.</p></div></div>
        <Link href="/projects/new" className={buttonVariants({ variant: "lime" })}>Use in a project</Link>
      </section>
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border md:grid-cols-4">
        {[["Price", `${rupees(a.price)} per ${a.unit}`], ["Success rate", `${a.success}%`], ["Average run", a.avgRun], ["Runs so far", a.runs.toLocaleString("en-PK")]].map(([k, v]) => <div key={k} className="bg-card p-4"><dt className="text-sm text-muted-foreground">{k}</dt><dd className="mt-1 font-mono text-xl font-semibold">{v}</dd></div>)}
      </dl>
      <p className="-mt-8 text-xs text-muted-foreground">Success rate: runs whose output the supervising freelancer approved without asking for changes.</p>
      <div className="grid gap-12 lg:grid-cols-2">
        <section aria-labelledby="can"><h2 id="can" className="text-xl font-semibold">What it does</h2><ul className="mt-4 grid gap-2">{a.skills.map((s) => <li key={s} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0" aria-hidden="true" />{s}</li>)}</ul></section>
        <section aria-labelledby="cannot"><h2 id="cannot" className="text-xl font-semibold">What it cannot do</h2><ul className="mt-4 grid gap-2">{a.limits.map((s) => <li key={s} className="flex gap-2"><Ban className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden="true" />{s}</li>)}</ul></section>
      </div>
      <section aria-labelledby="ex"><h2 id="ex" className="text-xl font-semibold">Example outputs</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-2">{a.examples.map((e) => <figure key={e.title} className="rounded-xl border bg-card"><figcaption className="border-b px-4 py-3 text-sm font-medium">{e.title}</figcaption><pre className="relative overflow-x-auto p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap">{e.body}</pre></figure>)}</div></section>
      <div className="grid gap-12 lg:grid-cols-2">
        <section aria-labelledby="sup"><h2 id="sup" className="text-xl font-semibold">Backed by these freelancers</h2>
          <ul className="mt-4 grid gap-4">{a.supervisors.map((n) => { const p = PEOPLE.find((x) => x.name === n); return <li key={n}><Link href={`/freelancers/${p?.slug}`} className="hover:underline"><Worker name={n} sub={p?.title} /></Link></li>; })}</ul></section>
        <section aria-labelledby="ver"><h2 id="ver" className="text-xl font-semibold">Version history</h2>
          <ol className="mt-4 grid gap-4 border-l pl-5">{a.history.map((h) => <li key={h.version} className="relative"><span aria-hidden="true" className="absolute top-1.5 -left-[25px] size-2.5 rounded-full bg-foreground ring-4 ring-background" /><p className="text-sm"><Mono className="font-medium">v{h.version}</Mono><span className="text-muted-foreground">, {h.date}</span></p><p className="text-sm text-muted-foreground">{h.note}</p></li>)}</ol></section>
      </div>
    </div>
  );
}
