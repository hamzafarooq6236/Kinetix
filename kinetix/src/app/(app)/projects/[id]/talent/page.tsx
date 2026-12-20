import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { confirmShortlist, decideCandidate, runMatching } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { Columns, Empty, Notice, PageHead, Panel, Row, Stack, Status, Tag } from "@/components/kit";
import { Button, buttonVariants } from "@/components/ui/button";
import { when } from "@/lib/format";
import { requireMember } from "@/lib/session";
import { db } from "@/server/infra/db";
import { MAX_INVITATIONS } from "@/server/rules/matching";

export const metadata: Metadata = { title: "Matched talent" };
const SHOWN = 50;
const PARTS = [["relevance", "Skill relevance", "50%"], ["verification", "Verification", "15%"], ["reputation", "Reputation", "15%"], ["availability", "Availability", "10%"], ["budget", "Budget fit", "10%"]] as const;

export default async function TalentPage({ params }: { params: Promise<{ id: string }> }) {
  const a = await requireMember(), { id } = await params;
  const project = (await db.project.findFirst({
    where: { id, ownerId: a.id },
    include: {
      versions: { where: { status: "Published" } }, invitations: { select: { accountId: true } },
      matchRuns: { orderBy: { run: "desc" }, take: 1, include: { _count: { select: { results: true } }, results: { orderBy: { position: "asc" }, take: SHOWN, include: { account: { select: { displayName: true, freelancerProfile: { select: { headline: true, skills: true, availability: true } } } } } } } },
    },
  })) ?? notFound();
  const version = project.versions[0], run = project.matchRuns[0], invited = new Set(project.invitations.map((i) => i.accountId));
  const back = <Link href={`/projects/${id}/prd`} className={buttonVariants({ variant: "outline" })}>Review PRD</Link>;
  if (!version) return <><PageHead title="Talent for your project" sub={project.title} /><Panel title="Matching"><Empty title="Publish the PRD first" action={back}>Matching starts after you approve a PRD version and it passes the posting checks.</Empty></Panel></>;

  const call = run && (await db.aiCall.findUnique({ where: { id: run.aiCallId }, select: { provider: true } }));
  const waiting = run?.lowConfidence && !run.confirmedAt && run.results.length > 0;
  return <>
    <PageHead title="Talent matched to your scope" sub={`${project.title}. PRD version ${version.version}${run ? `, ranking ${run.run} from ${when(run.createdAt, a.timezone)}` : ""}.`}>
      {back}<ActionForm action={runMatching} hidden={{ projectId: id }} submit={run ? "Run matching again" : "Run matching"} pending="Matching..." variant={run ? "outline" : "default"} />
    </PageHead>
    {run && run.prdVersionId !== version.id && <Notice tone="warn" title="This ranking used an earlier PRD version">Run matching again to rank talent for version {version.version}.</Notice>}
    {call?.provider === "offline-rules" && <Notice title="Ranked with the offline similarity rules">No AI key is configured. Skill similarity comes from word and spelling overlap, not from an AI model.</Notice>}
    {waiting && <Notice tone="warn" title="Confirm this shortlist before anyone is invited">The skill comparison is uncertain. Check the candidates, then confirm to send the priority invitations.
      <ActionForm action={confirmShortlist} hidden={{ projectId: id, runId: run.id }} submit="Confirm and send invitations" className="mt-3 grid gap-3" /></Notice>}

    {!run ? <Panel title="Candidates"><Empty title="No ranking yet">Run matching to compare every eligible Freelancer with your published PRD.</Empty></Panel>
      : !run.results.length ? <Panel title="Candidates"><Empty title="No eligible match" action={<Link href={`/projects/${id}`} className={buttonVariants({ variant: "outline" })}>Edit brief</Link>}>Nobody currently meets the skills, budget, availability and verification rules. Change the brief, or try again later.</Empty></Panel>
      : <Columns>
        <Panel title={`${run._count.results} eligible ${run._count.results === 1 ? "candidate" : "candidates"}`} aside={run._count.results > SHOWN && <span className="text-xs text-muted-foreground">First {SHOWN} shown</span>} flush>
          <ol className="divide-y">{run.results.map((r) => {
            const f = r.account.freelancerProfile, isInvited = invited.has(r.accountId);
            return <li key={r.id} className="grid gap-4 px-5 py-5">
              <div className="flex flex-wrap items-start gap-4">
                <div className="min-w-0 flex-1"><h3 className="text-[0.9375rem] font-semibold break-words">{r.position}. {r.account.displayName}</h3><p className="text-sm text-muted-foreground">{f?.headline}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">{f?.skills.map((s) => <span key={s} className="rounded border px-2 py-0.5 text-xs">{s}</span>)}</div></div>
                <div className="text-right"><strong className="block font-mono text-2xl font-semibold">{r.total}</strong><span className="text-xs text-muted-foreground">of 100</span></div>
              </div>
              <div className="flex flex-wrap gap-2">{r.position <= MAX_INVITATIONS && <Tag tone="info">Top {MAX_INVITATIONS}</Tag>}{isInvited && <Tag tone="ok">Invited</Tag>}{r.decision !== "None" && r.decision !== "Invited" && <Status value={r.decision} />}{f && <Status value={f.availability} />}</div>
              <p className="text-sm leading-relaxed">{r.explanation ?? (r.position <= MAX_INVITATIONS ? "An explanation is unavailable. The score below is complete." : "Explanations are written for the first five candidates.")}</p>
              <dl className="grid gap-2.5 rounded-lg bg-muted p-3 sm:grid-cols-5 sm:gap-4">{PARTS.map(([key, label, weight]) => { const share = Number(weight.replace("%", "")), earned = Math.round(r[key] * share) / 100; return <div key={key} className="grid grid-cols-[1fr_auto] items-baseline gap-x-2 gap-y-1.5 sm:grid-cols-1"><dt className="text-xs text-muted-foreground">{label}, {weight}</dt><dd className="font-mono text-sm font-medium sm:order-3">{earned}<span className="text-xs font-normal text-muted-foreground"> of {share}</span></dd><dd className="col-span-2 h-1.5 overflow-hidden rounded-full bg-card sm:col-span-1" aria-hidden="true"><span className="block h-full rounded-full bg-foreground" style={{ width: `${r[key]}%` }} /></dd></div>; })}</dl>
              <ActionForm action={decideCandidate} hidden={{ projectId: id, resultId: r.id }} className="grid gap-3" footer={<div className="flex flex-wrap gap-2">
                <Link href={`/passport/${r.accountId}`} className={buttonVariants({ variant: "outline", size: "sm" })}>View Passport<span className="sr-only"> of {r.account.displayName}</span></Link>
                {r.decision !== "Shortlisted" && <Button type="submit" name="decision" value="Shortlisted" variant="outline" size="sm">Shortlist</Button>}
                {!isInvited && <Button type="submit" name="decision" value="Invited" size="sm">Invite</Button>}
                {r.decision !== "Rejected" && <Button type="submit" name="decision" value="Rejected" variant="ghost" size="sm">Reject</Button>}
              </div>} />
            </li>;
          })}</ol>
        </Panel>
        <Stack>
          <Panel title="How ranking works">{PARTS.map(([key, label, weight]) => <Row key={key} label={label}>{weight}</Row>)}
            <p className="mt-3 text-xs leading-relaxed text-muted-foreground">Only verified, available Freelancers whose minimum budget fits are ranked. A total below 50 is left out. A newcomer without work history gets the neutral reputation of 50.</p></Panel>
          <Panel title="What your decisions do"><p className="text-sm leading-relaxed text-muted-foreground">Up to {MAX_INVITATIONS} top candidates receive a free priority invitation. Shortlisting and rejecting are stored as feedback. None of these decisions hires anyone.</p></Panel>
        </Stack>
      </Columns>}
  </>;
}
