"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useState } from "react";
import { AlertTriangle, ChevronRight, Clock, IdCard, RefreshCw } from "lucide-react";
import { useAiJobStream } from "@/components/ai/use-ai-job-stream";
import {
  FIELD_CLASS,
  HINT_CLASS,
  LABEL_CLASS,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
} from "@/components/scopescribe/field-styles";
import { type GateSpineChip, GateSpineShell } from "@/components/workspace/gate-spine-shell";
import type {
  DossierCandidateDto,
  MatchFactorDto,
  MatchRunSummaryDto,
  TalentDossierDto,
} from "@/server/matching-service";
import { PassportSlideOver } from "./passport-slide-over";

const DATE = new Intl.DateTimeFormat("en-PK", { day: "numeric", month: "short" });
const DATE_TIME = new Intl.DateTimeFormat("en-PK", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

const EXCLUSION_LABELS: Record<string, string> = {
  EMAIL_UNCONFIRMED: "email not confirmed",
  IDENTITY_NOT_APPROVED: "identity not approved",
  PROFILE_INCOMPLETE: "profile incomplete",
  UNAVAILABLE: "unavailable",
  MIN_BUDGET_ABOVE_PROJECT: "minimum budget above yours",
  SKILL_GATE: "a required skill unmatched",
  TOTAL_BELOW_THRESHOLD: "total below 50",
  ACCOUNT_INACTIVE: "account inactive",
  ADMIN: "admin account",
  OWNER: "your own account",
};

function score(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function percent(weight: number): string {
  return `${Math.round(weight * 100)}%`;
}

function runLabel(run: MatchRunSummaryDto): string {
  return `Run #${run.runNumber} · ${DATE.format(new Date(run.createdAt))}`;
}

function invitationLabel(c: DossierCandidateDto): string | null {
  if (!c.invitation) return null;
  if (c.invitation.status === "Acknowledged") return "Invitation acknowledged";
  if (c.invitation.status === "Declined") return "Invitation declined";
  return c.invitation.kind === "Priority" ? "Priority invite · credit-exempt" : "Invited by you";
}

async function postJson(url: string, body?: unknown): Promise<{ ok: boolean; message?: string }> {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body ?? {}),
    });
    if (res.ok) return { ok: true };
    const data = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
    return { ok: false, message: data?.error?.message ?? "Something went wrong. Try again." };
  } catch {
    return { ok: false, message: "Network error. Try again." };
  }
}

function FactorBars({ factors, total }: { factors: MatchFactorDto[]; total: number }) {
  return (
    <section
      aria-labelledby="factor-heading"
      className="rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="factor-heading" className="text-sm font-medium text-[var(--color-ink)]">
          R14 factor breakdown
        </h2>
        <p className="text-xs text-[var(--color-muted)] tabular-nums">
          Total {score(total)} = sum of weighted factors
        </p>
      </div>
      <ul className="mt-4 space-y-3.5">
        {factors.map((f) => (
          <li key={f.key}>
            <div className="grid grid-cols-[minmax(0,7.5rem)_minmax(0,1fr)_2.75rem] items-center gap-3 sm:grid-cols-[9rem_minmax(0,1fr)_3rem]">
              <span className="truncate text-[13px] text-[var(--color-ink)]">
                {f.label} <span className="text-[var(--color-muted)]">{percent(f.weight)}</span>
              </span>
              <span aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-[var(--color-track)]">
                <span
                  className="block h-full rounded-full"
                  style={{
                    width: `${Math.max(0, Math.min(100, f.score))}%`,
                    backgroundImage: "linear-gradient(90deg, #7FD8D0 0%, #C9B8F0 52%, #5B4FD6 100%)",
                  }}
                />
              </span>
              <span className="text-right text-[13px] text-[var(--color-ink)] tabular-nums">
                {score(f.score)}
                <span className="sr-only">
                  {" "}
                  out of 100, contributing {score(f.contribution)} points
                </span>
              </span>
            </div>
            {f.defaultNote ? (
              <p className="mt-1 text-xs text-[var(--color-warn)] sm:pl-[calc(9rem+0.75rem)]">{f.defaultNote}</p>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

function SkillMatches({ candidate }: { candidate: DossierCandidateDto }) {
  return (
    <section aria-labelledby="skills-heading" className="rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] p-4 sm:p-5">
      <h2 id="skills-heading" className="text-sm font-medium text-[var(--color-ink)]">
        Required skills
      </h2>
      <ul className="mt-3 space-y-2 text-[13px]">
        {candidate.skillMatches.map((m) => (
          <li key={m.requiredSkill} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
            <span className="min-w-0 break-words text-[var(--color-ink)]">
              {m.requiredSkill}
              <span className="text-[var(--color-muted)]"> → {m.matchedSkill ?? "no match"}</span>
            </span>
            <span className="text-xs text-[var(--color-muted)] tabular-nums">
              {m.via === "exact" ? "exact match" : `cosine ${m.similarity.toFixed(2)}`}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-[var(--color-muted)]">
        {candidate.relevantCredentialCount > 0
          ? `${candidate.relevantCredentialCount} approved credential(s) relevant to these skills.`
          : "No approved credential relevant to these skills yet."}
      </p>
    </section>
  );
}

function Rationale({
  candidate,
  run,
  projectId,
  onChanged,
}: {
  candidate: DossierCandidateDto;
  run: MatchRunSummaryDto;
  projectId: string;
  onChanged: () => void;
}) {
  const live = run.explanationStatus === "Pending" ? run.explanationJobId : null;
  const stream = useAiJobStream(live);
  const [retrying, setRetrying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (live && stream.phase !== "connecting" && stream.phase !== "live") onChanged();
  }, [live, stream.phase, onChanged]);

  const retry = async () => {
    setRetrying(true);
    setError(null);
    const result = await postJson(`/api/projects/${projectId}/matching/runs/${run.id}/explanation`);
    setRetrying(false);
    if (!result.ok) setError(result.message ?? "Retry failed.");
    onChanged();
  };

  let body: React.ReactNode;
  if (candidate.explanation) {
    body = <p className="mt-2 text-sm leading-relaxed text-[var(--color-ink)]">{candidate.explanation}</p>;
  } else if (run.explanationStatus === "Pending") {
    body = (
      <p role="status" className="mt-2 inline-flex items-center gap-2 text-sm text-[var(--color-muted)]">
        <Clock className="h-4 w-4" aria-hidden="true" />
        CAP-03 is writing the rationale{stream.status ? ` (${stream.status.toLowerCase()})` : ""}…
      </p>
    );
  } else if (run.explanationStatus === "Failed") {
    body = (
      <div className="mt-2 space-y-2">
        <p className="text-sm text-[var(--color-ink)]">
          The rationale is unavailable right now
          {run.explanationErrorCode ? ` (${run.explanationErrorCode.replaceAll("_", " ").toLowerCase()})` : ""}. The
          scores above are computed by code and are not affected.
        </p>
        <button type="button" onClick={retry} disabled={retrying} className={SECONDARY_BUTTON_CLASS}>
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          {retrying ? "Retrying…" : "Retry explanation"}
        </button>
        {error ? (
          <p role="alert" className="text-xs text-[var(--color-fail)]">
            {error}
          </p>
        ) : null}
      </div>
    );
  } else {
    body = (
      <p className="mt-2 text-sm text-[var(--color-muted)]">
        CAP-03 explains the top 20 candidates of each run; this candidate has no rationale.
      </p>
    );
  }

  return (
    <section aria-labelledby="rationale-heading" className="rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="rationale-heading" className="text-xs font-medium tracking-[0.06em] text-[var(--color-muted)] uppercase">
          CAP-03 rationale
        </h2>
        {candidate.explanation && run.explanationNeedsReview ? (
          <span className="rounded-full bg-[var(--color-warn-surface)] px-2.5 py-0.5 text-xs font-medium text-[var(--color-warn)]">
            Low confidence · read with care
          </span>
        ) : null}
      </div>
      {body}
    </section>
  );
}

function CandidateActions({
  candidate,
  projectId,
  onChanged,
}: {
  candidate: DossierCandidateDto;
  projectId: string;
  onChanged: () => void;
}) {
  const feedbackId = useId();
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState<null | "shortlist" | "reject" | "invite">(null);
  const [message, setMessage] = useState<{ tone: "ok" | "fail"; text: string } | null>(null);

  const act = async (kind: "shortlist" | "reject" | "invite") => {
    setBusy(kind);
    setMessage(null);
    const base = `/api/projects/${projectId}/matching/candidates/${encodeURIComponent(candidate.accountId)}`;
    const text = feedback.trim() || undefined;
    const result =
      kind === "invite"
        ? await postJson(`${base}/invite`, { feedback: text })
        : await postJson(`${base}/decision`, { decision: kind, feedback: text });
    setBusy(null);
    if (result.ok) {
      setFeedback("");
      setMessage({
        tone: "ok",
        text:
          kind === "invite"
            ? `${candidate.displayName} was invited. Nothing is awarded until you decide in Increment 2.`
            : kind === "shortlist"
              ? `${candidate.displayName} is shortlisted.`
              : `${candidate.displayName} is rejected and will not receive priority invitations.`,
      });
      onChanged();
    } else {
      setMessage({ tone: "fail", text: result.message ?? "Something went wrong." });
    }
  };

  const canInvite = !candidate.invitation && candidate.decision !== "Rejected";

  return (
    <section aria-labelledby="decision-heading" className="rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] p-4 sm:p-5">
      <h2 id="decision-heading" className="text-sm font-medium text-[var(--color-ink)]">
        Your decision
      </h2>
      <div className="mt-3">
        <label htmlFor={feedbackId} className={LABEL_CLASS}>
          Feedback (optional)
        </label>
        <textarea
          id={feedbackId}
          rows={2}
          maxLength={1000}
          value={feedback}
          onChange={(event) => setFeedback(event.target.value)}
          className={`${FIELD_CLASS} mt-1.5`}
        />
        <p className={HINT_CLASS}>
          Saved with your shortlist, rejection or invitation to inform later, reviewed matching changes.
        </p>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => act("shortlist")}
          disabled={busy !== null || candidate.decision === "Shortlisted"}
          className={SECONDARY_BUTTON_CLASS}
        >
          {candidate.decision === "Shortlisted" ? "Shortlisted" : busy === "shortlist" ? "Saving…" : "Shortlist"}
        </button>
        <button
          type="button"
          onClick={() => act("reject")}
          disabled={busy !== null || candidate.decision === "Rejected"}
          className={SECONDARY_BUTTON_CLASS}
        >
          {candidate.decision === "Rejected" ? "Rejected" : busy === "reject" ? "Saving…" : "Reject"}
        </button>
        {canInvite ? (
          <button type="button" onClick={() => act("invite")} disabled={busy !== null} className={PRIMARY_BUTTON_CLASS}>
            {busy === "invite" ? "Inviting…" : "Invite"}
          </button>
        ) : null}
      </div>
      {candidate.decision === "Rejected" && !candidate.invitation ? (
        <p className={HINT_CLASS}>Shortlist this candidate again to invite them.</p>
      ) : null}
      <p aria-live="polite" className="mt-2 min-h-[1.25rem] text-xs">
        {message ? (
          <span className={message.tone === "ok" ? "text-[var(--color-ok)]" : "text-[var(--color-fail)]"}>
            {message.text}
          </span>
        ) : null}
      </p>
    </section>
  );
}

function RunControls({ dossier, onChanged }: { dossier: TalentDossierDto; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rerun = async () => {
    setBusy(true);
    setError(null);
    const result = await postJson(`/api/projects/${dossier.project.id}/matching/runs`);
    setBusy(false);
    if (!result.ok) setError(result.message ?? "Re-run failed.");
    onChanged();
  };
  return (
    <div className="flex flex-col items-start gap-1.5 sm:items-end">
      <button type="button" onClick={rerun} disabled={busy || !dossier.canRerun} className={SECONDARY_BUTTON_CLASS}>
        <RefreshCw className="h-4 w-4" aria-hidden="true" />
        {busy ? "Queuing…" : dossier.runs.length ? "Re-run matching" : "Run matching"}
      </button>
      {!dossier.canRerun && dossier.rerunBlockedReason ? (
        <p className="text-xs text-[var(--color-muted)]">{dossier.rerunBlockedReason}</p>
      ) : null}
      {error ? (
        <p role="alert" className="text-xs text-[var(--color-fail)]">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function RunStatusBanner({ run }: { run: MatchRunSummaryDto }) {
  if (run.status === "Queued" || run.status === "Running") {
    return (
      <p role="status" className="flex items-start gap-2 rounded-xl border border-[#D9D4FA] bg-[var(--color-accent-soft)] px-4 py-3 text-sm text-[var(--color-ink)]">
        <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-accent)]" aria-hidden="true" />
        Run #{run.runNumber} is {run.status === "Queued" ? "queued" : "ranking eligible Freelancers"} on PRD v
        {run.prdVersionNumber}. This page refreshes when it finishes.
      </p>
    );
  }
  if (run.status === "Failed") {
    return (
      <p role="alert" className="flex items-start gap-2 rounded-xl border border-[#F2C4BE] bg-[var(--color-fail-surface)] px-4 py-3 text-sm text-[var(--color-ink)]">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-fail)]" aria-hidden="true" />
        <span>
          Run #{run.runNumber} failed{run.errorMessage ? `: ${run.errorMessage}` : "."} No scores were invented; re-run
          matching when AI is available.
        </span>
      </p>
    );
  }
  return null;
}

function RunHistory({ runs }: { runs: MatchRunSummaryDto[] }) {
  if (runs.length === 0) return null;
  return (
    <details className="rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] p-4 text-sm">
      <summary className="cursor-pointer font-medium text-[var(--color-ink)]">Match run history ({runs.length})</summary>
      <ol className="mt-3 space-y-2">
        {runs.map((run) => {
          const excluded = Object.entries(run.exclusions)
            .map(([code, n]) => `${n} ${EXCLUSION_LABELS[code] ?? code.toLowerCase()}`)
            .join(", ");
          return (
            <li key={run.id} className="text-[13px] text-[var(--color-ink)]">
              <span className="font-medium">
                #{run.runNumber} · {run.trigger === "Publication" ? "on publication" : "re-run"} · PRD v{run.prdVersionNumber}
              </span>
              <span className="text-[var(--color-muted)]">
                {" "}
                · {DATE_TIME.format(new Date(run.createdAt))} · {run.status}
                {run.status === "Completed"
                  ? ` · ${run.candidateCount} ranked of ${run.eligibleCount} eligible · ${run.invitedCount} invited`
                  : ""}
              </span>
              {excluded ? <span className="block text-xs text-[var(--color-muted)]">Excluded: {excluded}</span> : null}
            </li>
          );
        })}
      </ol>
    </details>
  );
}

export function TalentDossier({ dossier }: { dossier: TalentDossierDto }) {
  const router = useRouter();
  const refresh = useCallback(() => router.refresh(), [router]);
  const pickerId = useId();
  const { candidates, displayedRun, latestRun } = dossier;
  const [selectedId, setSelectedId] = useState<string | null>(candidates[0]?.accountId ?? null);
  const [passportFor, setPassportFor] = useState<DossierCandidateDto | null>(null);

  const selectedIndex = Math.max(
    0,
    candidates.findIndex((c) => c.accountId === selectedId),
  );
  const selected = candidates[selectedIndex] ?? null;

  const running = latestRun?.status === "Queued" || latestRun?.status === "Running";
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(refresh, 2500);
    return () => clearInterval(timer);
  }, [running, refresh]);

  const inviteTarget = Math.min(dossier.formula.priorityInvitationLimit, candidates.length);
  const invited = candidates.filter((c) => c.invitation).length;
  const progress = candidates.length ? (dossier.displayedRunPriorityInvites / Math.max(1, inviteTarget)) * 100 : 0;
  const chip: GateSpineChip | undefined = running
    ? { label: "Matching…", tone: "accent" }
    : latestRun?.status === "Failed"
      ? { label: "Last run failed", tone: "fail" }
      : displayedRun
        ? { label: `${dossier.displayedRunPriorityInvites}/${inviteTarget} priority invited`, tone: "ok" }
        : { label: dossier.publishedVersion ? "Not run yet" : "Not published", tone: "neutral" };

  const weights = dossier.formula.weights;
  const formulaText = `${Math.round(weights.relevance * 100)} Relevance · ${Math.round(weights.verification * 100)} Verification · ${Math.round(weights.reputation * 100)} Reputation · ${Math.round(weights.availability * 100)} Availability · ${Math.round(weights.budgetFit * 100)} Budget fit`;

  return (
    <GateSpineShell
      activeNav="projects"
      spineEyebrow={displayedRun ? `${runLabel(displayedRun)} · ${invited} invited` : dossier.project.title || "Talent Dossier"}
      spineTitle={displayedRun ? `Ranked candidates ${candidates.length}` : "Ranked candidates"}
      spineChip={chip}
      steps={candidates.map((c) => ({
        id: c.accountId,
        label: `${c.displayName} · ${score(c.total)}`,
        detail: invitationLabel(c) ?? (c.decision ? c.decision : `Rank ${c.rank}`),
        done: Boolean(c.invitation),
        status: c.invitation ? "done" : "open",
      }))}
      currentStepIndex={selected ? selectedIndex : -1}
      progressPercent={progress}
      onStepClick={(index) => setSelectedId(candidates[index]?.accountId ?? null)}
      spineFooter={
        <div className="space-y-2 border-t border-[var(--color-hairline)] pt-4 text-xs leading-relaxed text-[var(--color-muted)]">
          <p>{formulaText}</p>
          <p>
            Only totals of at least {dossier.formula.minTotal} are shown. Ties go to higher relevance, then a stable
            profile reference. The top {dossier.formula.priorityInvitationLimit} of each run get credit-exempt
            priority invitations.
          </p>
          <Link href={`/projects/${dossier.project.id}/prd`} className="font-medium text-[var(--color-accent-ink)] hover:underline">
            Back to ScopeScribe Studio
          </Link>
        </div>
      }
    >
      <div className="space-y-4">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className="text-xs text-[var(--color-muted)]">
              {dossier.project.title || "Untitled project"}
              {dossier.publishedVersion ? ` · PRD v${dossier.publishedVersion.number} published` : ""}
            </p>
            <h1 className="mt-1 text-xl font-medium text-[var(--color-ink)] sm:text-2xl">Talent Dossier</h1>
          </div>
          {dossier.publishedVersion ? <RunControls dossier={dossier} onChanged={refresh} /> : null}
        </header>

        {latestRun ? <RunStatusBanner run={latestRun} /> : null}

        {!dossier.publishedVersion ? (
          <section className="rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] p-5 text-sm">
            <p className="text-[var(--color-ink)]">
              Matching starts automatically when your PRD is published. Nothing is ranked before that.
            </p>
            <Link href={`/projects/${dossier.project.id}/prd`} className={`${PRIMARY_BUTTON_CLASS} mt-3`}>
              Open ScopeScribe Studio
            </Link>
          </section>
        ) : null}

        {dossier.publishedVersion && displayedRun && candidates.length === 0 ? (
          <section className="rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] p-5 text-sm">
            <h2 className="font-medium text-[var(--color-ink)]">No eligible match</h2>
            <p className="mt-1 text-[var(--color-muted)]">
              Run #{displayedRun.runNumber} found no Freelancer who passes every eligibility rule and required-skill
              check with a total of at least {dossier.formula.minTotal}. Nobody was added to fill the list. Revise the
              PRD and publish a new version, or re-run matching later.
            </p>
            <Link href={`/projects/${dossier.project.id}/prd`} className={`${SECONDARY_BUTTON_CLASS} mt-3`}>
              Revise the PRD
            </Link>
          </section>
        ) : null}

        {selected && displayedRun ? (
          <>
            <div className="md:hidden">
              <label htmlFor={pickerId} className={LABEL_CLASS}>
                Candidate
              </label>
              <select
                id={pickerId}
                value={selected.accountId}
                onChange={(event) => setSelectedId(event.target.value)}
                className={`${FIELD_CLASS} mt-1.5`}
              >
                {candidates.map((c) => (
                  <option key={c.accountId} value={c.accountId}>
                    #{c.rank} {c.displayName} · {score(c.total)}
                    {c.invitation ? " · invited" : ""}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs text-[var(--color-muted)]">
                  Rank {selected.rank} of {candidates.length}
                  {selected.headline ? ` · ${selected.headline}` : ""}
                </p>
                <h2 className="mt-1 text-xl font-medium break-words text-[var(--color-ink)] tabular-nums sm:text-2xl">
                  {selected.displayName} · {score(selected.total)}
                </h2>
              </div>
              <ul className="flex flex-wrap gap-1.5 text-xs font-medium">
                {invitationLabel(selected) ? (
                  <li className="rounded-full bg-[var(--color-accent-soft)] px-2.5 py-1 text-[var(--color-accent-ink)]">
                    {invitationLabel(selected)}
                  </li>
                ) : null}
                {selected.decision ? (
                  <li
                    className={`rounded-full px-2.5 py-1 ${
                      selected.decision === "Rejected"
                        ? "bg-[var(--color-fail-surface)] text-[var(--color-fail)]"
                        : "bg-[var(--color-ok-surface)] text-[var(--color-ok)]"
                    }`}
                  >
                    {selected.decision}
                  </li>
                ) : null}
              </ul>
            </div>

            <FactorBars factors={selected.factors} total={selected.total} />
            <Rationale candidate={selected} run={displayedRun} projectId={dossier.project.id} onChanged={refresh} />
            <SkillMatches candidate={selected} />

            <div className="flex flex-wrap items-center gap-3">
              <button type="button" onClick={() => setPassportFor(selected)} className={SECONDARY_BUTTON_CLASS}>
                <IdCard className="h-4 w-4" aria-hidden="true" />
                Open Passport
              </button>
              {candidates.length > 1 ? (
                <button
                  type="button"
                  onClick={() => setSelectedId(candidates[(selectedIndex + 1) % candidates.length]?.accountId ?? null)}
                  className="inline-flex min-h-10 items-center gap-1 rounded-lg px-2 text-sm font-medium text-[var(--color-accent-ink)] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]"
                >
                  Next candidate
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : null}
            </div>

            <CandidateActions key={selected.accountId} candidate={selected} projectId={dossier.project.id} onChanged={refresh} />
          </>
        ) : null}

        <RunHistory runs={dossier.runs} />

        <p className="text-xs leading-relaxed text-[var(--color-muted)]">
          Kinetix never awards a contract automatically. Invitations only ask Freelancers to look at your PRD;
          proposals and contracts unlock in Increment 2.
        </p>
      </div>

      {passportFor ? (
        <PassportSlideOver
          accountId={passportFor.accountId}
          fallbackName={passportFor.displayName}
          onClose={() => setPassportFor(null)}
        />
      ) : null}
    </GateSpineShell>
  );
}
