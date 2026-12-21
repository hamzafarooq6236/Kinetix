"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  GitBranch,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { useAiJobStream } from "@/components/ai/use-ai-job-stream";
import type {
  ForkFromHeldResult,
  ProjectPublicationStateDto,
  SubmitPublicationResult,
} from "@/server/publication-service";
import { formatScreeningReasonCategory } from "@/server/rules/screening";
import { PRD_DRAFT_SAVED_EVENT } from "./budget-realism-indicator";
import { PRIMARY_BUTTON_CLASS, SECONDARY_BUTTON_CLASS } from "./field-styles";
import { useScopeScribeStudio } from "./scopescribe-studio";

export const PRD_PUBLICATION_REFRESH_EVENT = "kinetix:prd-publication-refresh";

interface PublicationBannerProps {
  projectId: string;
  initialPublication: ProjectPublicationStateDto;
  canEdit: boolean;
}

const CAP07_STEP_LABELS: Record<string, string> = {
  "validating-input": "Validating PRD version & deterministic signals…",
  "calling-model": "Running CAP-07 fraud and policy screening…",
  "validating-output": "Applying hold thresholds and finalizing verdict…",
};

function formatPublishedTimestamp(iso: string | null): string {
  if (!iso) return "just now";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-PK", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function PrerequisiteRow({
  ok,
  label,
  detail,
}: {
  ok: boolean;
  label: string;
  detail: string;
}) {
  return (
    <li className="flex items-start gap-2 text-xs leading-relaxed">
      <span
        aria-hidden="true"
        className={`mt-1 h-2 w-2 shrink-0 rounded-full ${
          ok ? "bg-[var(--color-ok)]" : "bg-[#D7D9E3]"
        }`}
      />
      <span className="min-w-0 flex-1">
        <span className="font-medium text-[var(--color-ink)]">{label}</span>
        <span className="text-[var(--color-muted)]"> — {detail}</span>
      </span>
      <span
        className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
          ok
            ? "bg-[var(--color-ok-surface)] text-[var(--color-ok)]"
            : "bg-[#F0F1F5] text-[var(--color-muted)]"
        }`}
      >
        {ok ? "Met" : "Open"}
      </span>
    </li>
  );
}

export function PublicationBanner({
  projectId,
  initialPublication,
  canEdit,
}: PublicationBannerProps) {
  const studioBridge = useScopeScribeStudio();
  const ackCheckboxId = useId();
  const publishHeadingId = useId();

  const [publication, setPublication] =
    useState<ProjectPublicationStateDto>(initialPublication);
  const [acknowledged, setAcknowledged] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [forking, setForking] = useState(false);
  const [waitingForAdmin, setWaitingForAdmin] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionStatus, setActionStatus] = useState<string | null>(null);
  const [activeJobId, setActiveJobId] = useState<string | null>(() =>
    initialPublication.isScreeningPending
      ? (initialPublication.latestVersionScreening?.aiJobId ?? null)
      : null,
  );

  const stream = useAiJobStream(activeJobId);

  const refreshPublication = useCallback(async () => {
    try {
      const response = await fetch(
        `/api/projects/${encodeURIComponent(projectId)}/publication`,
        { cache: "no-store" },
      );
      if (!response.ok) return;
      const next = (await response.json()) as ProjectPublicationStateDto;
      setPublication(next);
      if (next.isScreeningPending && next.latestVersionScreening?.aiJobId) {
        setActiveJobId(next.latestVersionScreening.aiJobId);
      } else {
        setActiveJobId(null);
      }
    } catch {
      // Keep current state on transient network errors.
    }
  }, [projectId]);

  // Refresh when CAP-07 SSE reaches a terminal phase.
  useEffect(() => {
    if (!activeJobId) return;
    if (
      stream.phase !== "completed" &&
      stream.phase !== "failed" &&
      stream.phase !== "budget_exhausted" &&
      stream.phase !== "session_ended"
    ) {
      return;
    }
    const controller = new AbortController();
    fetch(`/api/projects/${encodeURIComponent(projectId)}/publication`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then((res) => (res.ok ? (res.json() as Promise<ProjectPublicationStateDto>) : null))
      .then((next) => {
        if (!next || controller.signal.aborted) return;
        setPublication(next);
        setActiveJobId(
          next.isScreeningPending && next.latestVersionScreening?.aiJobId
            ? next.latestVersionScreening.aiJobId
            : null,
        );
      })
      .catch(() => {
        // Ignore aborted fetches.
      });
    return () => controller.abort();
  }, [activeJobId, projectId, stream.phase]);

  // Fallback reconciliation poll while CAP-07 screening is Pending.
  useEffect(() => {
    if (!publication.isScreeningPending) return;
    const timer = setInterval(() => {
      void refreshPublication();
    }, 4000);
    return () => clearInterval(timer);
  }, [publication.isScreeningPending, refreshPublication]);

  // Refresh whenever draft, versions, CAP-01, or CAP-02 update.
  useEffect(() => {
    const onRefreshEvent = (event: Event) => {
      const detail = (event as CustomEvent<{ projectId?: string }>).detail;
      if (!detail || detail.projectId === projectId) {
        setAcknowledged(false);
        void refreshPublication();
      }
    };
    window.addEventListener(PRD_DRAFT_SAVED_EVENT, onRefreshEvent);
    window.addEventListener(PRD_PUBLICATION_REFRESH_EVENT, onRefreshEvent);
    return () => {
      window.removeEventListener(PRD_DRAFT_SAVED_EVENT, onRefreshEvent);
      window.removeEventListener(PRD_PUBLICATION_REFRESH_EVENT, onRefreshEvent);
    };
  }, [projectId, refreshPublication]);

  const handleSubmitPublish = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canEdit || submitting || !publication.latestVersion) return;
    setActionError(null);
    setActionStatus(null);

    if (!acknowledged) {
      setActionError(
        `Confirm that v${publication.latestVersion.number} is your latest version before publishing.`,
      );
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(
        `/api/projects/${encodeURIComponent(projectId)}/publish`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            prdVersionId: publication.latestVersion.id,
            acknowledged: true,
          }),
        },
      );
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        setActionError(
          body?.error?.message ?? "Could not submit this PRD version for screening.",
        );
        return;
      }
      const result = body as SubmitPublicationResult;
      setPublication(result.publication);
      setAcknowledged(false);
      setWaitingForAdmin(false);
      if (result.publication.isScreeningPending && result.aiJobId) {
        setActiveJobId(result.aiJobId);
      } else {
        setActiveJobId(null);
      }
    } catch {
      setActionError("Network error while submitting for publication. Try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRetryScreening = async () => {
    if (!canEdit || submitting || !publication.latestVersion) return;
    setActionError(null);
    setActionStatus(null);
    setSubmitting(true);
    try {
      const response = await fetch(
        `/api/projects/${encodeURIComponent(projectId)}/publish/retry`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            prdVersionId: publication.latestVersion.id,
          }),
        },
      );
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        setActionError(body?.error?.message ?? "Could not retry CAP-07 screening.");
        return;
      }
      const result = body as SubmitPublicationResult;
      setPublication(result.publication);
      if (result.publication.isScreeningPending && result.aiJobId) {
        setActiveJobId(result.aiJobId);
      } else {
        setActiveJobId(null);
      }
    } catch {
      setActionError("Network error while retrying CAP-07 screening. Try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleForkFromHeld = async () => {
    if (!canEdit || forking || !publication.latestVersion) return;
    setActionError(null);
    setActionStatus(null);
    setForking(true);
    try {
      const response = await fetch(
        `/api/projects/${encodeURIComponent(projectId)}/publish/fork`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            prdVersionId: publication.latestVersion.id,
          }),
        },
      );
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        setActionError(body?.error?.message ?? "Could not fork an editable draft.");
        return;
      }
      const result = body as ForkFromHeldResult;
      studioBridge?.applyAdoptedStudio(result.studio);
      setWaitingForAdmin(false);
      setActionStatus(
        `Draft ready for v${result.nextVersionNumber}. Version v${result.forkedFromVersionNumber} remains held and immutable; edit the canvas below, re-run CAP-01 and CAP-02, and save v${result.nextVersionNumber}.`,
      );
      requestAnimationFrame(() => {
        const titleInput = document.getElementById("prd-title");
        titleInput?.scrollIntoView({ behavior: "smooth", block: "center" });
        titleInput?.focus({ preventScroll: true });
      });
    } catch {
      setActionError("Network error while forking draft. Try again.");
    } finally {
      setForking(false);
    }
  };

  const {
    latestVersion,
    publishedVersion,
    latestVersionScreening,
    prerequisites,
    isLatestVersionHeld,
    isLatestVersionPendingRetry,
    isScreeningPending,
    nextVersionNumber,
  } = publication;

  const isDirtyInCanvas = studioBridge?.dirty ?? false;
  const draftAligned = prerequisites.draftMatchesLatestVersion && !isDirtyInCanvas;
  const latestStep = stream.steps.at(-1);
  const liveStepLabel = latestStep
    ? (CAP07_STEP_LABELS[latestStep] ?? latestStep)
    : stream.status === "Retrying"
      ? "Retrying CAP-07 screening after a transient AI error…"
      : "Running CAP-07 screening…";

  const showPublishPanel =
    !isScreeningPending &&
    !isLatestVersionHeld &&
    !isLatestVersionPendingRetry &&
    (latestVersion === null || latestVersion.status === "Saved");

  return (
    <div className="space-y-3">
      {/* Published confirmation banner */}
      {publishedVersion ? (
        <section
          aria-label="Published PRD status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#BFE3D2] bg-[var(--color-ok-surface)] px-4 py-3 text-sm text-[var(--color-ink)]"
        >
          <div className="flex items-start gap-2.5">
            <ShieldCheck
              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-ok)]"
              aria-hidden="true"
            />
            <div>
              <p className="font-medium text-[var(--color-ok)]">
                Published · v{publishedVersion.number}
              </p>
              <p className="mt-0.5 text-xs text-[var(--color-ink)]">
                Cleared CAP-07 screening and published on{" "}
                {formatPublishedTimestamp(
                  publishedVersion.publishedAt ?? publishedVersion.createdAt,
                )}
                . You can still edit the draft and save v{nextVersionNumber} to publish an update.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-2.5 py-0.5 text-xs font-medium text-[var(--color-ok)]">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              Live v{publishedVersion.number}
            </span>
            <Link href={`/projects/${projectId}/talent`} className={SECONDARY_BUTTON_CLASS}>
              Open Talent Dossier
            </Link>
          </div>
        </section>
      ) : null}

      {/* Live CAP-07 screening in progress */}
      {isScreeningPending && latestVersion ? (
        <section
          aria-label="CAP-07 screening in progress"
          role="status"
          aria-live="polite"
          className="rounded-xl border border-[#D9D4FA] bg-[var(--color-accent-soft)] p-4 text-sm text-[var(--color-rail)]"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Clock
                className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-accent)]"
                aria-hidden="true"
              />
              <div>
                <p className="font-medium">
                  Screening v{latestVersion.number} with CAP-07…
                </p>
                <p className="mt-0.5 text-xs text-[var(--color-slate)]">
                  {liveStepLabel}
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-0.5 text-xs font-medium text-[var(--color-accent-ink)]">
              <RefreshCw className="h-3 w-3 animate-spin" aria-hidden="true" />
              In progress
            </span>
          </div>
        </section>
      ) : null}

      {/* Held remediation banner */}
      {isLatestVersionHeld && latestVersion ? (
        <section
          aria-label="CAP-07 held remediation"
          className="space-y-3 rounded-xl border border-[#F0D9A6] bg-[var(--color-warn-surface)] p-4 text-sm text-[var(--color-ink)]"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <ShieldAlert
                className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-warn)]"
                aria-hidden="true"
              />
              <div>
                <h2 className="text-[15px] font-medium text-[var(--color-rail)]">
                  {latestVersionScreening?.outcome === "AdminKeptHeld"
                    ? `v${latestVersion.number} kept held after Admin review`
                    : `v${latestVersion.number} held by CAP-07 screening`}
                </h2>
                <p className="mt-0.5 text-xs leading-relaxed text-[var(--color-slate)]">
                  Version v{latestVersion.number} is immutable and has not been published.
                  {latestVersionScreening?.summary
                    ? ` ${latestVersionScreening.summary}`
                    : ""}
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-fail-surface)] px-2.5 py-0.5 text-xs font-medium text-[var(--color-fail)]">
              Held · v{latestVersion.number}
            </span>
          </div>

          {latestVersionScreening &&
          latestVersionScreening.reasonCategories.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-medium text-[var(--color-muted)]">
                Flagged categories:
              </span>
              {latestVersionScreening.reasonCategories.map((cat) => (
                <span
                  key={cat}
                  className="inline-flex items-center rounded-full border border-[#F3C7C1] bg-[var(--color-fail-surface)] px-2.5 py-0.5 text-xs font-medium text-[var(--color-fail)]"
                >
                  {formatScreeningReasonCategory(cat)}
                </span>
              ))}
            </div>
          ) : null}

          {latestVersionScreening &&
          latestVersionScreening.deterministicFlags.length > 0 ? (
            <ul className="space-y-1 border-t border-[#E6D4A8] pt-2.5 text-xs text-[var(--color-ink)]">
              {latestVersionScreening.deterministicFlags.map((flag, idx) => (
                <li key={`${flag.code}-${flag.field}-${idx}`}>
                  <span className="font-medium">{flag.field}:</span> {flag.message}
                  {flag.excerpt ? (
                    <span className="text-[var(--color-muted)]">
                      {" "}
                      (matched “{flag.excerpt}”)
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}

          {latestVersionScreening?.reviewReason ? (
            <div className="rounded-lg border border-[#E6D4A8] bg-white/80 px-3 py-2 text-xs">
              <span className="font-medium text-[var(--color-rail)]">
                Admin review reason:{" "}
              </span>
              <span className="text-[var(--color-ink)]">
                {latestVersionScreening.reviewReason}
              </span>
            </div>
          ) : null}

          {waitingForAdmin ? (
            <p
              role="status"
              aria-live="polite"
              className="rounded-lg border border-[#E6D4A8] bg-white/80 px-3 py-2 text-xs text-[var(--color-rail)]"
            >
              Waiting for Admin review. You will be notified by email and in-app once an
              Administrator decides, or you can fork v{nextVersionNumber} at any time.
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => void handleForkFromHeld()}
              disabled={!canEdit || forking}
              className={PRIMARY_BUTTON_CLASS}
            >
              <GitBranch className="h-4 w-4" aria-hidden="true" />
              {forking
                ? `Preparing v${nextVersionNumber}…`
                : `Edit & fork v${nextVersionNumber}`}
            </button>
            {latestVersionScreening?.outcome === "Held" ? (
              <button
                type="button"
                onClick={() => {
                  setWaitingForAdmin(true);
                  setActionError(null);
                }}
                className={SECONDARY_BUTTON_CLASS}
              >
                Wait for Admin review
              </button>
            ) : null}
          </div>
        </section>
      ) : null}

      {/* PendingRetry banner */}
      {isLatestVersionPendingRetry && latestVersion ? (
        <section
          aria-label="CAP-07 screening retry required"
          className="space-y-3 rounded-xl border border-[#F3C7C1] bg-[var(--color-fail-surface)] p-4 text-sm text-[var(--color-ink)]"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-fail)]"
                aria-hidden="true"
              />
              <div>
                <h2 className="text-[15px] font-medium text-[var(--color-fail)]">
                  Screening unavailable · v{latestVersion.number} not published
                </h2>
                <p className="mt-0.5 text-xs leading-relaxed text-[var(--color-ink)]">
                  {latestVersionScreening?.errorMessage ??
                    "CAP-07 screening could not complete. Your PRD stays unpublished until screening succeeds."}
                </p>
              </div>
            </div>
            <span className="inline-flex items-center rounded-full bg-white px-2.5 py-0.5 text-xs font-medium text-[var(--color-fail)]">
              PendingRetry
            </span>
          </div>

          <div>
            <button
              type="button"
              onClick={() => void handleRetryScreening()}
              disabled={!canEdit || submitting}
              className={PRIMARY_BUTTON_CLASS}
            >
              <RefreshCw
                className={`h-4 w-4 ${submitting ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              {submitting ? "Retrying CAP-07…" : "Retry Screening (CAP-07)"}
            </button>
          </div>
        </section>
      ) : null}

      {/* Publish PRD panel */}
      {showPublishPanel ? (
        <section
          aria-labelledby={publishHeadingId}
          className="space-y-3.5 rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2
                id={publishHeadingId}
                className="text-[15px] font-medium text-[var(--color-rail)]"
              >
                Publish PRD
              </h2>
              <p className="mt-0.5 text-xs text-[var(--color-muted)]">
                Publication runs deterministic checks plus CAP-07 screening before your PRD
                goes live.
              </p>
            </div>
            <span className="inline-flex items-center rounded-full border border-[var(--color-hairline)] bg-[var(--color-canvas)] px-2.5 py-0.5 text-xs font-medium text-[var(--color-rail)]">
              {latestVersion ? `Target: v${latestVersion.number}` : "No saved version yet"}
            </span>
          </div>

          <ul className="space-y-1.5 border-y border-[var(--color-hairline)] py-3">
            <PrerequisiteRow
              ok={prerequisites.clientGateAllowed}
              label="Verified active Client"
              detail={
                prerequisites.clientGateAllowed
                  ? "Email confirmed and Client profile active."
                  : (prerequisites.clientGateMessage ?? "Complete Client verification.")
              }
            />
            <PrerequisiteRow
              ok={prerequisites.hasSavedVersion && draftAligned}
              label="Latest saved version"
              detail={
                !prerequisites.hasSavedVersion
                  ? "Save your draft as v1 before publishing."
                  : draftAligned
                    ? `v${latestVersion!.number} matches your current draft.`
                    : `You have edits beyond v${latestVersion!.number}; save as v${nextVersionNumber} first.`
              }
            />
            <PrerequisiteRow
              ok={prerequisites.milestonePlanOk}
              label="Milestone plan"
              detail={
                prerequisites.milestonePlanOk
                  ? "Milestones sum exactly to budget and fall within deadline."
                  : (prerequisites.milestoneIssues[0] ?? "Fix milestone amounts and due dates.")
              }
            />
            <PrerequisiteRow
              ok={prerequisites.clarityOk}
              label="CAP-01 scope clarity"
              detail={prerequisites.clarityMessage}
            />
            <PrerequisiteRow
              ok={prerequisites.budgetRealismOk}
              label="CAP-02 budget realism"
              detail={prerequisites.budgetRealismMessage}
            />
          </ul>

          <form
            aria-labelledby={publishHeadingId}
            onSubmit={(e) => void handleSubmitPublish(e)}
            className="space-y-3"
          >
            <div className="flex items-start gap-2.5">
              <input
                id={ackCheckboxId}
                name="acknowledged"
                type="checkbox"
                checked={acknowledged}
                disabled={
                  !canEdit ||
                  !latestVersion ||
                  !draftAligned ||
                  !prerequisites.canSubmitWithAcknowledgment ||
                  submitting
                }
                onChange={(event) => {
                  setAcknowledged(event.target.checked);
                  if (event.target.checked) setActionError(null);
                }}
                className="mt-0.5 h-4 w-4 shrink-0 rounded border border-[#8B8EA5] accent-[var(--color-accent)]"
              />
              <label
                htmlFor={ackCheckboxId}
                className="text-xs leading-relaxed text-[var(--color-ink)]"
              >
                {latestVersion
                  ? `I confirm that v${latestVersion.number} is the latest version of this PRD and is ready for CAP-07 screening and publication.`
                  : "Save a PRD version above to acknowledge and publish."}
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={
                  !canEdit ||
                  !latestVersion ||
                  !draftAligned ||
                  !prerequisites.canSubmitWithAcknowledgment ||
                  !acknowledged ||
                  submitting
                }
                className={PRIMARY_BUTTON_CLASS}
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                {submitting
                  ? "Submitting for CAP-07…"
                  : latestVersion
                    ? `Publish v${latestVersion.number}`
                    : "Publish PRD"}
              </button>
              {!prerequisites.canSubmitWithAcknowledgment && latestVersion ? (
                <span className="text-xs text-[var(--color-muted)]">
                  Complete every open prerequisite above to enable publication.
                </span>
              ) : null}
            </div>
          </form>
        </section>
      ) : null}

      {actionError ? (
        <div
          role="alert"
          aria-live="assertive"
          className="rounded-xl border border-[#F3C7C1] bg-[var(--color-fail-surface)] px-4 py-2.5 text-xs font-medium text-[var(--color-fail)]"
        >
          {actionError}
        </div>
      ) : null}

      {actionStatus ? (
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl border border-[#D9D4FA] bg-[var(--color-accent-soft)] px-4 py-2.5 text-xs text-[var(--color-rail)]"
        >
          {actionStatus}
        </div>
      ) : null}
    </div>
  );
}
