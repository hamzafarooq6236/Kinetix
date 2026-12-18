import { CircleCheck, CircleDashed } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { applySuggestion, approvePrd, regenerate } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { Check, Columns, Empty, Notice, PageHead, Panel, Row, Stack, Status, Tag } from "@/components/kit";
import { buttonVariants } from "@/components/ui/button";
import { day, rupees, when } from "@/lib/format";
import { requireMember } from "@/lib/session";
import { db } from "@/server/infra/db";
import { splitList } from "@/server/rules/matching";
import { gate, type Brief } from "@/server/rules/scoping";
import { readBrief, type Narrative } from "@/server/scoping-service";

export const metadata: Metadata = { title: "PRD review" };
const FIELDS: Record<Narrative["suggestions"][number]["field"], string> = {
  exclusions: "Out-of-scope items", constraints: "Constraints", targetUsers: "Target users", successCriteria: "Success criteria", technical: "Technical preferences",
  references: "Reference assets", dependencies: "Dependencies", risks: "Risks and assumptions", communication: "Communication", startWindow: "Start window",
};

const Part = ({ title, children }: { title: string; children: React.ReactNode }) => <section className="border-b py-4 first:pt-0 last:border-0 last:pb-0"><h3 className="mb-1.5 text-[15px] font-bold">{title}</h3><div className="text-sm leading-relaxed break-words whitespace-pre-line">{children}</div></section>;
const List = ({ items }: { items: string[] }) => <ul className="ml-5 list-disc whitespace-normal">{items.map((x, i) => <li key={i}>{x}</li>)}</ul>;

function Scope({ b, n }: { b: Brief; n: Narrative }) {
  const optional = ([["Technical preferences", b.technical], ["Reference assets", b.references], ["Dependencies and access", b.dependencies], ["Risks and assumptions", b.risks], ["Communication", b.communication], ["Start window", b.startWindow]] as const).filter(([, value]) => value);
  return <>
    <Part title="Summary">{n.summary}</Part>
    <Part title="Goals">{b.goals}</Part>
    <Part title="Objectives"><List items={n.objectives} /></Part>
    <Part title="Deliverables">{b.deliverables ? <List items={b.deliverables.split("\n").filter(Boolean)} /> : "Not provided"}</Part>
    <Part title="Milestones and acceptance">{b.milestones.length ? <ol className="grid gap-3 whitespace-normal">{b.milestones.map((m, i) => <li key={i}><strong>{i + 1}. {m.title || "Untitled"}</strong>, {rupees(m.amount)}, due {day(m.date)}<br /><span className="text-muted-foreground">{m.criteria || "No acceptance criteria"}</span></li>)}</ol> : "Not provided"}</Part>
    <Part title="Success criteria">{b.successCriteria || "Not provided"}</Part>
    <Part title="Boundaries">Out of scope: {b.exclusions || "Not provided"}{"\n"}Constraints: {b.constraints || "Not provided"}{"\n"}Target users: {b.targetUsers || "Not provided"}</Part>
    {optional.length > 0 && <Part title="Further details">{optional.map(([label, value]) => `${label}: ${value}`).join("\n")}</Part>}
  </>;
}

export default async function PrdPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ v?: string }> }) {
  const a = await requireMember(), { id } = await params, { v: wanted } = await searchParams;
  const project = (await db.project.findFirst({ where: { id, ownerId: a.id }, include: { versions: { orderBy: { version: "desc" }, include: { screenings: { orderBy: { createdAt: "desc" }, take: 1 } } } } })) ?? notFound();
  const latest = project.versions[0];
  if (!latest) return <><PageHead title="Review your project scope" /><Panel title="PRD"><Empty title="No PRD yet" action={<Link href={`/projects/${id}`} className={buttonVariants()}>Open brief</Link>}>Generate the first version from your brief.</Empty></Panel></>;
  const v = wanted ? project.versions.find((x) => String(x.version) === wanted) ?? notFound() : latest;

  const call = v.aiCallId ? await db.aiCall.findUnique({ where: { id: v.aiCallId }, select: { provider: true } }) : null;
  const b = readBrief(v.brief), n = v.narrative as unknown as Narrative, current = readBrief(project.brief), g = gate(b), screening = v.screenings[0];
  const isLatest = v.id === latest.id, changed = isLatest && JSON.stringify(current) !== JSON.stringify(b);
  // A screening that stopped before finishing can be resumed after the two-minute AI deadline.
  const stalled = v.status === "PendingScreening" && Date.now() - +v.updatedAt > 120_000;
  const canApprove = isLatest && (v.status === "Draft" || v.status === "PendingRetry" || stalled);
  const published = project.versions.some((x) => x.status === "Published");

  return <>
    <PageHead title="Review your project scope" sub={`${b.title}. PRD version ${v.version}, created ${when(v.createdAt, a.timezone)}.`}>
      <Link href={`/projects/${id}`} className={buttonVariants({ variant: "outline" })}>Edit brief</Link>
      {published && <Link href={`/projects/${id}/talent`} className={buttonVariants()}>Find talent</Link>}
    </PageHead>

    {call?.provider === "offline-rules" && <Notice title="Written by the offline rules, not by an AI model">No AI key is configured, so fixed rules arranged your brief into this draft. Review it as you would any draft.</Notice>}
    {!isLatest && <Notice tone="warn" title="You are reading an earlier version">Only version {latest.version} can be approved.</Notice>}
    {v.lowConfidence && <Notice tone="warn" title="Some results are uncertain">At least one check returned low confidence. Read the questions and indicators carefully before you approve.</Notice>}
    {v.status === "PendingRetry" && <Notice tone="warn" title="Screening did not finish">Your approval is saved, but nothing was published. Run the checks again.</Notice>}
    {v.status === "PendingScreening" && !stalled && <Notice title="Screening is running">Reload this page in a moment.</Notice>}
    {v.status === "Held" && <Notice tone="warn" title="Held for administrator review">This version stays unpublished until an administrator decides.</Notice>}
    {v.status === "Rejected" && <Notice tone="bad" title="This version was rejected">{screening?.reviewReason} Edit the brief and create a new version.</Notice>}
    {v.status === "Published" && <Notice tone="ok" title="Published">This version is ready for talent matching.</Notice>}

    <Columns>
      <Stack>
        <Panel title={`PRD version ${v.version}`} aside={<Status value={v.status} />}><Scope b={b} n={n} /></Panel>
        {n.questions.length > 0 && <Panel title="Questions to settle"><List items={n.questions} /></Panel>}
        {n.gaps.length > 0 && <Panel title="Make criteria observable"><List items={n.gaps} /></Panel>}
        {isLatest && n.suggestions.length > 0 && <Panel title="Suggested wording" flush>
          <p className="border-b px-5 py-3 text-[13px] text-muted-foreground">A suggestion counts only after you add it to your brief and create a new version.</p>
          <ul className="divide-y">{n.suggestions.map((s) => <li key={s.field} className="flex flex-wrap items-center gap-3 px-5 py-4 text-sm"><div className="min-w-0 flex-1"><strong>{FIELDS[s.field]}</strong><p className="break-words text-muted-foreground">{s.text}</p></div>
            {current[s.field] ? <Tag tone="ok">In your brief</Tag> : <ActionForm action={applySuggestion} hidden={{ projectId: id, field: s.field, value: s.text }} submit="Use" variant="outline" size="sm" />}</li>)}</ul>
        </Panel>}
      </Stack>
      <Stack>
        {isLatest && (changed || v.status === "Rejected") && <Panel title="New version">
          <p className="mb-4 text-sm text-muted-foreground">{changed ? "Your brief has changed since this version." : "Change the brief before you create a new version."}</p>
          {changed && <ActionForm action={regenerate} hidden={{ projectId: id }} submit={`Create version ${latest.version + 1}`} pending="Creating version..." variant="outline" full />}
        </Panel>}
        {canApprove && <Panel title="Your approval">
          {v.creepFlags.length > 0 || v.lowConfidence ? <p className="mb-2 text-[13px] text-warning">Approving accepts the uncertainty shown on this page.</p> : null}
          <ActionForm action={approvePrd} hidden={{ projectId: id, versionId: v.id }} submit={v.status === "Draft" ? "Approve and run posting checks" : "Run posting checks again"} pending="Running checks..." full>
            <Check name="acknowledged">I reviewed version {v.version}, including its acceptance criteria, exclusions and indicators.</Check>
          </ActionForm>
          {!g.passed && <p className="mt-3 text-xs leading-relaxed text-muted-foreground">This version cannot be approved yet. Complete the open checklist items in your brief.</p>}
        </Panel>}
        <Panel title="Checklist" aside={<Tag tone={g.passed ? "ok" : "warn"}>{g.completed} of 20</Tag>}>
          <ul className="grid gap-2.5 text-[13px]">{g.items.map((i) => <li key={i.no} className="flex gap-2">{i.done ? <CircleCheck className="mt-0.5 size-4 shrink-0 text-success" aria-label="Complete" /> : <CircleDashed className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-label="Open" />}<span>{i.label}{i.core && <span className="text-muted-foreground">, required</span>}{i.problem && <span className={`block text-xs ${i.core ? "text-danger" : "text-muted-foreground"}`}>{i.problem}</span>}</span></li>)}</ul>
        </Panel>
        <Panel title="Scope indicators">
          <Row label="Checklist coverage">{v.coverage}%</Row>
          <Row label="Scope clarity">{v.clarity === null ? "Unavailable" : `${v.clarity} / 100`}</Row>
          <Row label="Scope creep risk">{v.creepScore} / 10</Row>
          {v.creepFlags.length > 0 && <Row label="Risk flags">{v.creepFlags.join(", ")}</Row>}
          <Row label="Budget">{b.budget === null ? "Not set" : rupees(b.budget)}</Row>
          <Row label="Budget realism">{v.budgetRating ?? "Unavailable"}</Row>
          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{v.budgetAdvice} {v.sampleCount > 0 && `Based on ${v.sampleCount} seeded demonstration amounts from 26 October 2026, not market research.`} These indicators are advice and do not block approval.</p>
        </Panel>
        <Panel title="Terms"><Row label="Category">{b.category || "Not set"}</Row><Row label="Skills">{splitList(b.skills).join(", ") || "Not set"}</Row><Row label="Deadline">{day(b.deadline)}</Row><Row label="Revisions per milestone">{b.revisions ?? "Not set"}</Row></Panel>
        {screening && <Panel title="Posting screening" aside={<Status value={screening.status} />}><Row label="Checked">{when(screening.createdAt, a.timezone)}</Row>{screening.reasons.length > 0 && <Row label="Reasons">{screening.reasons.join(", ")}</Row>}{screening.reviewReason && <Row label="Administrator">{screening.reviewReason}</Row>}</Panel>}
        <Panel title="Version history" flush><ul className="divide-y">{project.versions.map((x) => <li key={x.id} className="flex items-center justify-between gap-3 px-5 py-2 text-sm"><Link href={`/projects/${id}/prd?v=${x.version}`} aria-current={x.id === v.id ? "page" : undefined} className={`flex min-h-11 items-center ${x.id === v.id ? "font-bold" : "text-primary underline"}`}>Version {x.version}</Link><Status value={x.status} /></li>)}</ul></Panel>
      </Stack>
    </Columns>
  </>;
}
