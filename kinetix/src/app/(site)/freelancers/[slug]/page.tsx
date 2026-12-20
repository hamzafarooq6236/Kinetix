import { BadgeCheck, MapPin, Star } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar, Mono, SampleBadge, Worker } from "@/components/system";
import { buttonVariants } from "@/components/ui/button";
import { AGENTS, PEOPLE, SERVICES } from "@/lib/demo";
import { rupees } from "@/lib/format";

export const metadata: Metadata = { title: "Freelancer profile" };
const REVIEWS = [["Areeba Khan", "Clear plan, and every agent change came to me already reviewed. I always knew what I was approving.", "Dec 2026"], ["Hina Baloch", "Delivered the booking flow a week early. The tests caught two problems before I saw the build.", "Nov 2026"]];

export default async function FreelancerProfile({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params, p = PEOPLE.find((x) => x.slug === slug) ?? notFound();
  const agents = AGENTS.filter((a) => p.agents.includes(a.slug)), services = SERVICES.filter((s) => s.by === p.name);
  return (
    <div className="grid gap-12">
      <section className="flex flex-wrap items-start justify-between gap-6">
        <div className="flex items-start gap-5"><Avatar name={p.name} size={80} />
          <div className="grid gap-2"><div className="flex flex-wrap items-center gap-3"><h1 className="text-3xl font-semibold">{p.name}</h1><SampleBadge /></div><p className="text-lg text-muted-foreground">{p.title}</p>
            <p className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground"><span className="flex items-center gap-1 text-foreground"><Star className="size-4 fill-current" aria-hidden="true" />{p.rating.toFixed(1)}<span className="text-muted-foreground"> from {p.reviews} reviews</span></span><span>{p.jobs} projects completed</span><span>Replies in {p.response}</span><span className="flex items-center gap-1"><MapPin className="size-3.5" aria-hidden="true" />{p.city}</span>{p.verified && <span className="flex items-center gap-1"><BadgeCheck className="size-4" aria-hidden="true" />Identity verified</span>}</p></div></div>
        <div className="flex gap-2"><Link href="/messages" className={buttonVariants({ variant: "outline" })}>Message</Link><Link href="/projects/new" className={buttonVariants({ variant: "lime" })}>Invite to a project</Link></div>
      </section>
      <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="grid content-start gap-12">
          <section><h2 className="text-xl font-semibold">About</h2><p className="mt-3 max-w-[68ch] leading-relaxed">{p.about}</p><ul className="mt-4 flex flex-wrap gap-2">{p.skills.map((s) => <li key={s} className="rounded-md bg-muted px-2.5 py-1 text-sm">{s}</li>)}</ul></section>
          <section aria-labelledby="agents"><h2 id="agents" className="text-xl font-semibold">Agents I work with</h2><p className="mt-1 text-muted-foreground">What each agent does on my projects, and what I always do myself.</p>
            <ul className="mt-5 divide-y rounded-xl border bg-card">{agents.map((a) => <li key={a.slug} className="grid gap-3 p-4 sm:grid-cols-[1fr_1fr]"><Link href={`/agents/${a.slug}`} className="hover:underline"><Worker name={a.name} agent version={a.version} sub={a.does} /></Link><p className="text-sm text-muted-foreground"><span className="font-medium text-foreground">I keep: </span>{a.limits[0]}</p></li>)}</ul></section>
          <section aria-labelledby="portfolio"><h2 id="portfolio" className="text-xl font-semibold">Portfolio</h2>
            <ul className="mt-5 grid gap-4 sm:grid-cols-2">{[["Clinic appointment booking", "Next.js, PostgreSQL. 6 screens. Delivered in 3 weeks."], ["Society event portal", "Registration, QR check-in and attendance export."]].map(([t, d], i) => <li key={t} className="overflow-hidden rounded-xl border bg-card"><div aria-hidden="true" className="grid h-36 grid-cols-3 gap-2 bg-muted p-4">{[0, 1, 2].map((k) => <span key={k} className={`rounded-md bg-card ${k === i ? "row-span-2" : ""}`} />)}</div><div className="p-4"><h3 className="font-medium">{t}</h3><p className="text-sm text-muted-foreground">{d}</p></div></li>)}</ul></section>
          <section aria-labelledby="reviews"><h2 id="reviews" className="text-xl font-semibold">Reviews</h2>
            <ul className="mt-5 grid gap-6">{REVIEWS.map(([who, text, when]) => <li key={who} className="grid gap-2"><p className="leading-relaxed">{text}</p><p className="text-sm text-muted-foreground">{who}, {when}</p></li>)}</ul></section>
        </div>
        <aside id="packages" aria-labelledby="pk" className="grid content-start gap-4"><h2 id="pk" className="text-xl font-semibold">Packages</h2>
          {services.flatMap((s) => s.packages.map((k) => <section key={k.name} className="rounded-xl border bg-card p-4"><div className="flex items-baseline justify-between"><h3 className="font-medium">{k.name}</h3><Mono className="text-base font-semibold">{rupees(k.price)}</Mono></div><p className="text-sm text-muted-foreground">{k.days} days, with {s.agents.join(" and ")}</p><ul className="mt-3 grid gap-1 text-sm">{k.includes.map((x) => <li key={x}>{x}</li>)}</ul></section>))}
          {!services.length && <p className="text-sm text-muted-foreground">No fixed packages. Invite {p.name.split(" ")[0]} to quote on your plan.</p>}
        </aside>
      </div>
    </div>
  );
}
