import type { Metadata } from "next";
import { decideEvidence, decideIdentity, enforce, reviewHeld } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { Area, Choice, Empty, Notice, PageHead, Panel, Row, Stack, Status, TabLinks } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { day, rupees, when } from "@/lib/format";
import { requireAdmin } from "@/lib/session";
import { db } from "@/server/infra/db";
import { readBrief } from "@/server/scoping-service";

export const metadata: Metadata = { title: "Review queues" };
const PAGE = 25;
const TABS = ["identity", "evidence", "submissions", "accounts"] as const;

const Reason = ({ id }: { id: string }) => <Area id={`reason-${id}`} name="reason" label="Review reason" hint="The person affected can read this." maxLength={1000} required />;
const Decide = ({ approve, reject, yes = "Approve", no = "Reject" }: { approve: string; reject: string; yes?: string; no?: string }) => <div className="flex flex-wrap gap-2"><Button type="submit" name="decision" value={approve}>{yes}</Button><Button type="submit" name="decision" value={reject} variant="outline">{no}</Button></div>;

async function Identity({ zone }: { zone: string }) {
  const items = await db.identityRequest.findMany({ where: { status: "Pending" }, orderBy: { createdAt: "asc" }, take: PAGE, include: { account: { select: { displayName: true, email: true, emailConfirmedAt: true } } } });
  if (!items.length) return <Panel title="Mock identity"><Empty title="No request is waiting">New synthetic identity requests appear here.</Empty></Panel>;
  return <Stack>{items.map((r) => <Panel key={r.id} title={r.account.displayName} aside={<Status value={r.status} />}>
    <Row label="Email">{r.account.email}</Row><Row label="Synthetic reference">{r.reference}</Row><Row label="Declaration">Synthetic reference confirmed</Row><Row label="Requested">{when(r.createdAt, zone)}</Row>
    <ActionForm action={decideIdentity} hidden={{ id: r.id }} className="mt-4 grid gap-3" footer={<Decide approve="approve" reject="reject" />}><Reason id={r.id} /></ActionForm>
  </Panel>)}</Stack>;
}

async function Evidence({ zone }: { zone: string }) {
  const items = await db.competenceEvidence.findMany({ where: { status: { in: ["Pending", "Approved"] } }, orderBy: [{ status: "asc" }, { createdAt: "asc" }], take: PAGE, include: { account: { select: { displayName: true } } } });
  if (!items.length) return <Panel title="Competence evidence"><Empty title="No evidence to review">Submitted certificates appear here.</Empty></Panel>;
  return <Stack>{items.map((e) => <Panel key={e.id} title={e.title} aside={<Status value={e.status} />}>
    <Row label="Freelancer">{e.account.displayName}</Row><Row label="Issuer">{e.issuer}</Row><Row label="Skills">{e.skills.join(", ")}</Row><Row label="Issued">{day(e.issueDate)}</Row><Row label="Expires">{e.expiryDate ? day(e.expiryDate) : "No expiry stated"}</Row>
    <Row label="Issuer score">{e.issuerScore ?? "Not assessed"}</Row>{e.reference && <Row label="Credential reference">{e.reference}</Row>}<Row label="Submitted">{when(e.createdAt, zone)}</Row>{e.reason && <Row label="Earlier reason">{e.reason}</Row>}
    <Row label="File"><a href={`/evidence/${e.id}`} className="text-primary underline">{e.fileName}</a></Row>
    <p className="mt-2 text-xs text-muted-foreground">Opening the file is recorded in the audit history.</p>
    <ActionForm action={decideEvidence} hidden={{ id: e.id }} className="mt-4 grid gap-3" footer={e.status === "Pending" ? <Decide approve="Approved" reject="Rejected" /> : <Button type="submit" name="decision" value="Revoked" variant="destructive" className="w-fit">Revoke approval</Button>}><Reason id={e.id} /></ActionForm>
  </Panel>)}</Stack>;
}

async function Submissions({ zone }: { zone: string }) {
  const [items, blocked] = await Promise.all([
    db.screening.findMany({ where: { status: "Held" }, orderBy: { createdAt: "asc" }, take: PAGE, include: { prdVersion: { include: { project: { include: { owner: { select: { displayName: true } } } } } } } }),
    db.prdVersion.count({ where: { status: "PendingRetry" } }),
  ]);
  const providers = new Map((await db.aiCall.findMany({ where: { id: { in: items.map((s) => s.aiCallId) } }, select: { id: true, provider: true } })).map((c) => [c.id, c.provider]));
  return <>
    {blocked > 0 && <Notice tone="warn" title={`${blocked} ${blocked === 1 ? "submission has" : "submissions have"} no screening result`}>Publication stays blocked until the owner runs the checks again. A missing result cannot be approved here.</Notice>}
    {!items.length ? <Panel title="Held submissions"><Empty title="Nothing is held">Suspicious or uncertain project postings appear here.</Empty></Panel> : <Stack>{items.map((s) => {
      const b = readBrief(s.prdVersion.brief);
      return <Panel key={s.id} title={b.title} aside={<Status value={s.status} />}>
        <Row label="Client">{s.prdVersion.project.owner.displayName}</Row><Row label="PRD version">{s.prdVersion.version}</Row><Row label="Risk">{s.risk} / 100</Row><Row label="Confidence">{s.confidence.toFixed(2)}</Row>
        <Row label="Reasons">{s.reasons.join(", ") || "Low confidence"}</Row><Row label="Checked by">{providers.get(s.aiCallId) === "offline-rules" ? "Offline rules, no AI model" : "AI model and rules"}</Row><Row label="Submitted">{when(s.createdAt, zone)}</Row>
        <details className="mt-3 rounded-md bg-muted p-4 text-sm" open><summary className="cursor-pointer font-bold">Submitted content</summary>
          <dl className="mt-3 grid gap-3 leading-relaxed break-words whitespace-pre-line">{([["Goals", b.goals], ["Budget", b.budget === null ? "" : rupees(b.budget)], ["Deliverables", b.deliverables], ["Milestones", b.milestones.map((m) => `${m.title}: ${m.criteria}`).join("\n")], ["Constraints", b.constraints], ["Out of scope", b.exclusions], ["Target users", b.targetUsers], ["Success criteria", b.successCriteria], ["Technical preferences", b.technical], ["References", b.references], ["Dependencies", b.dependencies], ["Risks", b.risks], ["Communication", b.communication], ["Start window", b.startWindow]] as const).filter(([, value]) => value).map(([label, value]) => <div key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd>{value}</dd></div>)}</dl></details>
        <ActionForm action={reviewHeld} hidden={{ id: s.id }} className="mt-4 grid gap-3" footer={<Decide approve="approve" reject="reject" yes="Accept and publish" />}><Reason id={s.id} /></ActionForm>
        <p className="mt-3 text-xs text-muted-foreground">A flag is evidence for review, not proof of fraud. This decision does not change the account.</p>
      </Panel>;
    })}</Stack>}
  </>;
}

async function Accounts({ q }: { q: string }) {
  const contains = { contains: q, mode: "insensitive" as const };
  const items = await db.account.findMany({ where: { isAdmin: false, ...(q ? { OR: [{ email: contains }, { displayName: contains }] } : { status: { not: "Active" } }) }, orderBy: { createdAt: "desc" }, take: PAGE });
  const flags = await db.screening.findMany({ where: { status: { not: "Clear" }, prdVersion: { project: { ownerId: { in: items.map((a) => a.id) } } } }, select: { risk: true, prdVersion: { select: { project: { select: { ownerId: true } } } } } });
  return <>
    <form role="search" className="mb-5 flex flex-wrap gap-3"><input type="hidden" name="tab" value="accounts" /><Input name="q" type="search" defaultValue={q} placeholder="Email or display name" aria-label="Search accounts" className="max-w-sm flex-1 bg-card" /><Button type="submit" variant="outline">Search</Button></form>
    {!items.length ? <Panel title="Accounts"><Empty title={q ? "No account found" : "No account is limited"}>{q ? "Check the spelling or search for a shorter part of the name." : "Search by email or name to review an account."}</Empty></Panel> : <Stack>{items.map((a) => {
      const own = flags.filter((f) => f.prdVersion.project.ownerId === a.id);
      return <Panel key={a.id} title={a.displayName} aside={<Status value={a.status} />}>
        <Row label="Email">{a.email}{!a.emailConfirmedAt && ", not confirmed"}</Row><Row label="Mock identity"><Status value={a.identityStatus} /></Row><Row label="Flagged postings">{own.length ? `${own.length}, highest risk ${Math.max(...own.map((f) => f.risk))}` : "None"}</Row>
        <ActionForm action={enforce} hidden={{ id: a.id }} submit="Record decision" className="mt-4 grid gap-3">
          <Choice id={`decision-${a.id}`} name="decision" label="Decision" required options={a.status === "Active" ? ["Warning", "Restricted", "Suspended"] : [["Active", "Restore access"], "Warning", a.status === "Suspended" ? "Restricted" : "Suspended"]} /><Reason id={a.id} />
        </ActionForm>
      </Panel>;
    })}</Stack>}
  </>;
}

export default async function QueuePage({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string }> }) {
  const admin = await requireAdmin(), query = await searchParams, zone = admin.timezone;
  const tab = TABS.find((t) => t === query.tab) ?? "identity";
  const [identity, evidence, held] = await Promise.all([db.identityRequest.count({ where: { status: "Pending" } }), db.competenceEvidence.count({ where: { status: "Pending" } }), db.screening.count({ where: { status: "Held" } })]);
  return <>
    <PageHead title="Verification and moderation" sub="Every decision needs a reason and is recorded. Up to 25 records are shown, oldest first." />
    <TabLinks label="Review queues" path="/admin/queue" current={tab} tabs={[["identity", `Mock identity (${identity})`], ["evidence", `Evidence (${evidence})`], ["submissions", `Submissions (${held})`], ["accounts", "Accounts"]]} />
    <div className="max-w-3xl">{tab === "identity" ? <Identity zone={zone} /> : tab === "evidence" ? <Evidence zone={zone} /> : tab === "submissions" ? <Submissions zone={zone} /> : <Accounts q={String(query.q ?? "").trim()} />}</div>
  </>;
}
