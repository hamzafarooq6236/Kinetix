import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createProject } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { GigEditor } from "@/components/gig-editor";
import { Empty, Notice, PageHead, Panel, Row, Status } from "@/components/kit";
import { CostMeter, Mono, SampleBadge, Worker } from "@/components/system";
import { buttonVariants } from "@/components/ui/button";
import { AGENTS, PROJECT, TASKS } from "@/lib/demo";
import { rupees, when } from "@/lib/format";
import { requireAccount } from "@/lib/session";
import type { CurrentAccount } from "@/server/account-service";
import { balance } from "@/server/credit-service";
import { db } from "@/server/infra/db";
import { opportunities } from "@/server/matching-service";

export const metadata: Metadata = { title: "Dashboard" };

function NextStep({ a }: { a: CurrentAccount }) {
  const profile = <Link className="underline" href="/profile">Open your profile</Link>;
  if (a.status !== "Active") return <Notice tone="bad" title={`Your account is ${a.status.toLowerCase()}`}>You can still read your own records. Read your notifications for the reason.</Notice>;
  if (!a.emailConfirmedAt) return <Notice tone="warn" title="Confirm your email address">Open the link we sent. You can complete your profile in the meantime. {profile}</Notice>;
  if (!a.clientProfile?.activatedAt && !a.freelancerProfile?.activatedAt) return <Notice tone="warn" title="Complete your profile"><Link className="underline" href="/onboarding">Finish setting up</Link> or {profile} to activate your role.</Notice>;
  if (a.identityStatus === "Pending") return <Notice title="Identity request is waiting for review">An administrator will review your synthetic reference.</Notice>;
  if (a.identityStatus !== "Approved") return <Notice tone="warn" title="Request mock identity approval">{profile} to send a synthetic reference. Publishing and matching need it.</Notice>;
  return null;
}

const Section = ({ title, aside, children, id }: { title: string; aside?: React.ReactNode; children: React.ReactNode; id: string }) => (
  <section aria-labelledby={id} className="grid content-start gap-3"><div className="flex flex-wrap items-center justify-between gap-3"><h2 id={id} className="text-[0.9375rem] font-semibold">{title}</h2>{aside}</div>{children}</section>
);

async function FreelancerDashboard({ a }: { a: CurrentAccount }) {
  const [feed, total, events] = await Promise.all([opportunities(a.id), balance(db, a.id), db.creditEvent.findMany({ where: { accountId: a.id }, orderBy: { createdAt: "desc" }, take: 20 })]);
  const runs = [["Scaffold-3", 11, 4950], ["QA Sentinel", 18, 5400], ["Copy Draft Pro", 0, 0]] as const;
  return (
    <>
      <PageHead title="Your work" sub="Orders, agent costs and the projects matched to your Passport."><Link href="/opportunities" className={buttonVariants()}>View opportunities</Link></PageHead>
      <NextStep a={a} />
      <div className="grid gap-8">
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border lg:grid-cols-4">
          {[["Earned this month", rupees(41400), "After your 8% fee"], ["In escrow for you", rupees(41400), "Milestone 2, Campus portal"], ["Agent compute this month", rupees(10350), "29 runs"], ["Proposal credits", String(total), "Maximum 20"]].map(([k, v, s], i) => <div key={k} className="bg-card p-4"><dt className="text-sm text-muted-foreground">{k}</dt><dd className="mt-1 font-mono text-xl font-semibold">{v}</dd><dd className="text-xs text-muted-foreground">{s}{i < 3 && <span className="sr-only">. Sample data.</span>}</dd></div>)}
        </dl>
        <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
          <div className="grid gap-8">
            <Section id="orders" title="Active orders" aside={<SampleBadge />}>
              <Link href={`/workspace/${PROJECT.id}`} className="grid gap-3 rounded-xl border bg-card p-4 hover:border-input sm:grid-cols-[1fr_auto] sm:items-center">
                <span className="grid gap-1"><span className="font-medium">{PROJECT.title}</span><span className="text-sm text-muted-foreground">Milestone 2 of 3, due 10 Feb 2027. 2 items wait for the client, 1 agent run is working.</span></span>
                <span className="inline-flex items-center gap-1 text-sm">Open workspace<ArrowRight className="size-4" aria-hidden="true" /></span>
              </Link>
            </Section>
            <Panel title="Matched leads" aside={<span className="text-xs text-muted-foreground">From your real matches</span>}>
              {feed.items.slice(0, 5).map((p) => <Row key={p.id} label={p.title}>{p.invited ? "Invited" : "Matched"}</Row>)}
              {!feed.items.length && <p className="text-sm text-muted-foreground">No matched project yet. Keep your skills and availability current.</p>}
            </Panel>
            <Section id="gig" title="Package editor" aside={<SampleBadge />}><div className="rounded-xl border bg-card p-5"><GigEditor /></div></Section>
          </div>
          <div className="grid gap-8">
            <Section id="usage" title="Agent usage and cost" aside={<SampleBadge />}>
              <ul className="divide-y rounded-xl border bg-card">{runs.map(([n, count, cost]) => { const ag = AGENTS.find((x) => x.name === n)!; return <li key={n} className="flex items-center justify-between gap-3 p-4"><Worker name={n} agent version={ag.version} size={28} sub={`${count} runs`} /><Mono className="text-sm">{rupees(cost)}</Mono></li>; })}</ul>
            </Section>
            <Panel title="Earn-to-Bid credits">
              <Row label="Available">{total}</Row><Row label="Reserved">0</Row><Row label="Pending refund">0</Row><Row label="Maximum balance">20</Row>
              <h3 className="mt-5 mb-1 text-sm font-semibold">Credit history</h3>
              {events.map((e) => <Row key={e.id} label={`${e.kind}, ${when(e.createdAt, a.timezone)}`}>+{e.amount}</Row>)}
              {!events.length && <p className="text-sm text-muted-foreground">Ten credits arrive when your role is activated.</p>}
            </Panel>
          </div>
        </div>
      </div>
    </>
  );
}

async function ClientDashboard({ a }: { a: CurrentAccount }) {
  const projects = await db.project.findMany({ where: { ownerId: a.id }, orderBy: { updatedAt: "desc" }, include: { versions: { orderBy: { version: "desc" }, take: 1 } } });
  const waiting = TASKS.filter((t) => t.status === "review"), delivered = TASKS.filter((t) => t.status === "done");
  return (
    <>
      <PageHead title="Your projects" sub="Start with a brief. Kinetix turns it into a plan that you approve before any work or payment."><Link href="/projects/new" className={buttonVariants({ variant: "lime" })}>Post a project</Link></PageHead>
      <NextStep a={a} />
      <div className="grid gap-8">
        <Section id="waiting" title={`Waiting for your approval (${waiting.length})`} aside={<SampleBadge />}>
          <ul className="divide-y rounded-xl border bg-card">{waiting.map((t) => (
            <li key={t.id} className="grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
              <span className="grid gap-1.5"><span className="text-sm font-medium"><Mono className="mr-2 text-muted-foreground">{t.id}</Mono>{t.title}</span><Worker name={t.assignee.name} agent version={t.assignee.version} supervisor={t.assignee.supervisor} size={24} /></span>
              <Link href={`/workspace/${PROJECT.id}`} className={buttonVariants({ variant: "outline", size: "sm" })}>Review<span className="sr-only"> {t.id}</span></Link>
            </li>))}</ul>
        </Section>
        <div className="grid items-start gap-8 lg:grid-cols-2">
          <Section id="spend" title="Spend against budget" aside={<SampleBadge />}><div className="rounded-xl border bg-card p-4"><p className="mb-3 text-sm font-medium">{PROJECT.title}</p><CostMeter label="Spent so far" estimate={PROJECT.estimate} spent={PROJECT.spent} budget={PROJECT.budget} /></div></Section>
          <Section id="delivered" title="Recent deliveries" aside={<SampleBadge />}>
            <ul className="divide-y rounded-xl border bg-card">{delivered.map((t) => <li key={t.id} className="flex items-center justify-between gap-3 p-4"><span className="grid gap-1.5"><span className="text-sm font-medium">{t.title}</span><Worker name={t.assignee.name} agent={t.assignee.agent} size={22} /></span><span className="text-xs text-muted-foreground">Approved by you</span></li>)}</ul>
          </Section>
        </div>
        <Panel title="Projects" aside={<ActionForm action={createProject} submit="Create project" variant="outline" size="sm" />} flush>
          {projects.length ? (
            <ul className="divide-y">
              {projects.map((p) => {
                const latest = p.versions[0];
                return (
                  <li key={p.id} className="flex flex-wrap items-center gap-3 px-5 py-4">
                    <div className="min-w-0 flex-1 basis-52">
                      <strong className="block text-sm font-medium break-words">{p.title}</strong>
                      <span className="text-xs text-muted-foreground">{latest ? `PRD version ${latest.version}` : "Brief in progress"}, updated {when(p.updatedAt, a.timezone)}</span>
                    </div>
                    <Status value={latest?.status ?? p.status} />
                    <Link aria-label={`Open ${p.title}`} className={buttonVariants({ variant: "outline", size: "sm" })} href={`/projects/${p.id}${latest?.status === "Published" ? "/talent" : latest ? "/prd" : ""}`}>Open</Link>
                  </li>
                );
              })}
            </ul>
          ) : <Empty title="Start with a clear brief">Create a project, review its PRD and approve it before matching starts.</Empty>}
        </Panel>
      </div>
    </>
  );
}

export default async function Dashboard() {
  const a = await requireAccount();
  if (a.isAdmin) redirect("/admin/queue");
  return (a.activeRole ?? (a.freelancerProfile ? "Freelancer" : "Client")) === "Freelancer" ? <FreelancerDashboard a={a} /> : <ClientDashboard a={a} />;
}

