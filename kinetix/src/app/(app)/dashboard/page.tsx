import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createProject } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { Columns, Empty, Notice, PageHead, Panel, Row, Status } from "@/components/kit";
import { buttonVariants } from "@/components/ui/button";
import { when } from "@/lib/format";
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
  if (!a.clientProfile?.activatedAt && !a.freelancerProfile?.activatedAt) return <Notice tone="warn" title="Complete your profile">{profile} to activate your role.</Notice>;
  if (a.identityStatus === "Pending") return <Notice title="Identity request is waiting for review">An administrator will review your synthetic reference.</Notice>;
  if (a.identityStatus !== "Approved") return <Notice tone="warn" title="Request mock identity approval">{profile} to send a synthetic reference. Publishing and matching need it.</Notice>;
  return null;
}

async function FreelancerDashboard({ a }: { a: CurrentAccount }) {
  const [feed, total, events] = await Promise.all([
    opportunities(a.id), balance(db, a.id), db.creditEvent.findMany({ where: { accountId: a.id }, orderBy: { createdAt: "desc" }, take: 20 }),
  ]);
  return (
    <>
      <PageHead title="Your work" sub="Opportunities and proposal credits for your Freelancer role."><Link href="/opportunities" className={buttonVariants()}>View opportunities</Link></PageHead>
      <NextStep a={a} />
      <Columns>
        <Panel title="Matched opportunities">
          {feed.items.slice(0, 5).map((p) => <Row key={p.id} label={p.title}>{p.invited ? "Invited" : "Matched"}</Row>)}
          {!feed.items.length && <p className="text-sm text-muted-foreground">No matched project yet. Keep your skills and availability current.</p>}
        </Panel>
        <Panel title="Earn-to-Bid credits">
          <Row label="Available">{total}</Row>
          <Row label="Reserved">0</Row>
          <Row label="Pending refund">0</Row>
          <Row label="Maximum balance">20</Row>
          <h3 className="mt-5 mb-1 text-sm font-bold">Credit history</h3>
          {events.map((e) => <Row key={e.id} label={`${e.kind}, ${when(e.createdAt, a.timezone)}`}>+{e.amount}</Row>)}
          {!events.length && <p className="text-sm text-muted-foreground">Ten credits arrive when your role is activated.</p>}
        </Panel>
      </Columns>
    </>
  );
}

async function ClientDashboard({ a }: { a: CurrentAccount }) {
  const projects = await db.project.findMany({ where: { ownerId: a.id }, orderBy: { updatedAt: "desc" }, include: { versions: { orderBy: { version: "desc" }, take: 1 } } });
  return (
    <>
      <PageHead title="Your projects" sub="Start with a brief. Kinetix turns it into a PRD that you approve before matching."><ActionForm action={createProject} submit="Create project" /></PageHead>
      <NextStep a={a} />
      <Panel title="Projects" flush>
        {projects.length ? (
          <ul className="divide-y">
            {projects.map((p) => {
              const latest = p.versions[0];
              return (
                <li key={p.id} className="flex flex-wrap items-center gap-3 px-5 py-4">
                  <div className="min-w-0 flex-1 basis-52">
                    <strong className="block text-sm break-words">{p.title}</strong>
                    <span className="text-xs text-muted-foreground">{latest ? `PRD version ${latest.version}` : "Brief in progress"}, updated {when(p.updatedAt, a.timezone)}</span>
                  </div>
                  <Status value={latest?.status ?? p.status} />
                  <Link aria-label={`Open ${p.title}`} className={buttonVariants({ variant: "outline" })} href={`/projects/${p.id}${latest?.status === "Published" ? "/talent" : latest ? "/prd" : ""}`}>Open</Link>
                </li>
              );
            })}
          </ul>
        ) : <Empty title="Start with a clear brief">Create a project, review its PRD and approve it before matching starts.</Empty>}
      </Panel>
    </>
  );
}

export default async function Dashboard() {
  const a = await requireAccount();
  if (a.isAdmin) redirect("/admin/queue");
  return (a.activeRole ?? (a.freelancerProfile ? "Freelancer" : "Client")) === "Freelancer" ? <FreelancerDashboard a={a} /> : <ClientDashboard a={a} />;
}
