"use client";

import Link from "next/link";
import { useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  Eye,
  FileCheck2,
  FileWarning,
  RefreshCw,
  ScrollText,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  XCircle,
} from "lucide-react";
import { SignOutButton } from "@/components/auth/sign-out-button";
import type { AdminQueueHeldScreeningItem } from "@/server/publication-service";
import { formatPkr } from "@/server/rules/scoping";
import { formatScreeningReasonCategory } from "@/server/rules/screening";
import { DECISION_REASON_MIN_LENGTH } from "@/server/rules/verification";
import type {
  AdminQueueEvidenceItem,
  AdminQueueIdentityItem,
  AdminVerificationQueueResult,
} from "@/server/verification-service";

export interface AdminQueueData extends AdminVerificationQueueResult {
  heldScreenings?: AdminQueueHeldScreeningItem[];
  counts: AdminVerificationQueueResult["counts"] & {
    heldScreenings?: number;
  };
}

type QueueEntry =
  | {
      key: string;
      kind: "identity";
      createdAt: string;
      item: AdminQueueIdentityItem;
    }
  | {
      key: string;
      kind: "evidence";
      createdAt: string;
      item: AdminQueueEvidenceItem;
    }
  | {
      key: string;
      kind: "screening";
      createdAt: string;
      item: AdminQueueHeldScreeningItem;
    };

interface AdminQueueWorkbenchProps {
  initialQueue: AdminQueueData;
  adminName: string;
  adminEmail: string;
}

interface ApiErrorPayload {
  error?: {
    code?: string;
    message?: string;
  };
}

const SILK_HORIZONTAL =
  "linear-gradient(90deg, #7FD8D0 0%, #C9B8F0 52%, #5B4FD6 100%)";
const SILK_VERTICAL =
  "linear-gradient(180deg, #7FD8D0 0%, #C9B8F0 52%, #5B4FD6 100%)";

const PANEL_CLASS =
  "rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)]";
const SECTION_LABEL_CLASS = "text-xs font-medium text-[var(--color-muted)]";
const BUTTON_PRIMARY_CLASS =
  "inline-flex min-h-[44px] flex-1 items-center justify-center rounded-lg bg-[var(--color-accent)] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[var(--color-accent-hover)] disabled:cursor-not-allowed disabled:opacity-50";
const BUTTON_REJECT_CLASS =
  "inline-flex min-h-[44px] flex-1 items-center justify-center rounded-lg border border-[var(--color-line-strong)] bg-[var(--color-surface)] px-4 py-2 text-sm font-medium text-[var(--color-fail)] transition-colors hover:border-[var(--color-fail-line)] hover:bg-[var(--color-fail-surface)] disabled:cursor-not-allowed disabled:opacity-50";
const BUTTON_SECONDARY_CLASS =
  "inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-[var(--color-line-strong)] bg-[var(--color-surface)] px-3.5 py-2 text-sm font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-canvas)]";

type QueueSection = "pending" | "held" | "approved";

function DetailRow({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2">
      <dt className="shrink-0 text-[var(--color-muted)]">{label}</dt>
      <dd className="min-w-0 text-right font-medium break-words text-[var(--color-ink)]">
        {children}
      </dd>
    </div>
  );
}

function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  if (bytes >= 1024) {
    return `${Math.round(bytes / 1024)} KB`;
  }
  return `${bytes} B`;
}

function formatDateTime(iso: string): string {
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

function formatOldestAge(entries: readonly QueueEntry[]): string {
  if (entries.length === 0) return "Queue clear";
  const oldestMs = entries.reduce((min, entry) => {
    const t = new Date(entry.createdAt).getTime();
    return Number.isFinite(t) ? Math.min(min, t) : min;
  }, Date.now());
  const diffHours = Math.max(0, Math.floor((Date.now() - oldestMs) / 3_600_000));
  if (diffHours < 1) return "Oldest < 1 hour";
  if (diffHours < 24) return `Oldest ${diffHours}h`;
  const days = Math.floor(diffHours / 24);
  return `Oldest ${days} ${days === 1 ? "day" : "days"}`;
}

function mimeLabel(mime: string): string {
  if (mime === "application/pdf") return "PDF · magic bytes verified";
  if (mime === "image/png") return "PNG · magic bytes verified";
  if (mime === "image/jpeg") return "JPEG · magic bytes verified";
  return mime;
}

export function AdminQueueWorkbench({
  initialQueue,
  adminName,
  adminEmail,
}: AdminQueueWorkbenchProps) {
  const [queue, setQueue] = useState<AdminQueueData>(initialQueue);
  const [sectionTab, setSectionTab] = useState<QueueSection>("pending");
  const [decidedCountInSession, setDecidedCountInSession] = useState(0);
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const spineListRef = useRef<HTMLOListElement>(null);

  const heldEntries = useMemo<QueueEntry[]>(
    () =>
      (queue.heldScreenings ?? []).map((item) => ({
        key: `screening:${item.id}`,
        kind: "screening" as const,
        createdAt: item.createdAt,
        item,
      })),
    [queue.heldScreenings],
  );

  const pendingEntries = useMemo<QueueEntry[]>(() => {
    const combined: QueueEntry[] = [
      ...queue.competenceEvidences.map((item) => ({
        key: `evidence:${item.id}`,
        kind: "evidence" as const,
        createdAt: item.createdAt,
        item,
      })),
      ...queue.identityRequests.map((item) => ({
        key: `identity:${item.id}`,
        kind: "identity" as const,
        createdAt: item.createdAt,
        item,
      })),
      ...heldEntries,
    ];
    combined.sort(
      (a, b) =>
        new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
    );
    return combined;
  }, [heldEntries, queue.competenceEvidences, queue.identityRequests]);

  const approvedEntries = useMemo<QueueEntry[]>(
    () =>
      queue.approvedEvidences.map((item) => ({
        key: `approved:${item.id}`,
        kind: "evidence" as const,
        createdAt: item.decidedAt ?? item.createdAt,
        item,
      })),
    [queue.approvedEvidences],
  );

  const visibleEntries =
    sectionTab === "pending"
      ? pendingEntries
      : sectionTab === "held"
        ? heldEntries
        : approvedEntries;

  const [selectedKey, setSelectedKey] = useState<string | null>(
    pendingEntries[0]?.key ?? null,
  );

  const selectedEntry = useMemo(() => {
    if (visibleEntries.length === 0) return null;
    return (
      visibleEntries.find((entry) => entry.key === selectedKey) ??
      visibleEntries[0] ??
      null
    );
  }, [selectedKey, visibleEntries]);

  const normalizedReason = reason.trim().replace(/\s+/g, " ");
  const hasValidReason = normalizedReason.length >= DECISION_REASON_MIN_LENGTH;

  const totalHandledAndOpen = pendingEntries.length + decidedCountInSession;
  const progressPercent =
    totalHandledAndOpen === 0
      ? 100
      : Math.round((decidedCountInSession / totalHandledAndOpen) * 100);

  async function refreshQueue(preferredNextKey?: string | null) {
    setRefreshing(true);
    try {
      const response = await fetch("/api/admin/queue", {
        method: "GET",
        cache: "no-store",
      });
      const payload = (await response.json()) as AdminQueueData &
        ApiErrorPayload;
      if (!response.ok) {
        setErrorMessage(
          payload.error?.message ?? "Unable to refresh the review queue.",
        );
        return;
      }
      setQueue(payload);
      if (preferredNextKey !== undefined) {
        setSelectedKey(preferredNextKey);
      }
    } catch {
      setErrorMessage("Network error while refreshing the review queue.");
    } finally {
      setRefreshing(false);
    }
  }

  async function handleIdentityDecision(decision: "Approved" | "Rejected") {
    if (!selectedEntry || selectedEntry.kind !== "identity") return;
    setErrorMessage(null);
    setStatusMessage(null);

    if (!hasValidReason) {
      setErrorMessage(
        `Enter a decision reason of at least ${DECISION_REASON_MIN_LENGTH} characters.`,
      );
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(
        `/api/admin/queue/identity/${encodeURIComponent(selectedEntry.item.id)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            decision,
            reason: normalizedReason,
          }),
        },
      );

      const payload = (await response.json()) as {
        bonusCreditsGranted?: number;
        auditEventId?: string;
      } & ApiErrorPayload;

      if (!response.ok) {
        setErrorMessage(
          payload.error?.message ?? "Unable to record identity decision.",
        );
        return;
      }

      const bonusSuffix =
        payload.bonusCreditsGranted && payload.bonusCreditsGranted > 0
          ? ` (+${payload.bonusCreditsGranted} verified-profile credits granted)`
          : "";
      setStatusMessage(
        `Identity declaration ${selectedEntry.item.reference} marked ${decision}${bonusSuffix}. Audit log recorded and applicant notified.`,
      );
      setReason("");
      setDecidedCountInSession((c) => c + 1);
      await refreshQueue(null);
    } catch {
      setErrorMessage("Network error while submitting identity decision.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleEvidenceDecision(
    decision: "Approved" | "Rejected" | "Revoked",
  ) {
    if (!selectedEntry || selectedEntry.kind !== "evidence") return;
    setErrorMessage(null);
    setStatusMessage(null);

    if (!hasValidReason) {
      setErrorMessage(
        `Enter a decision reason of at least ${DECISION_REASON_MIN_LENGTH} characters.`,
      );
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(
        `/api/admin/queue/evidence/${encodeURIComponent(selectedEntry.item.id)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            decision,
            reason: normalizedReason,
          }),
        },
      );

      const payload = (await response.json()) as {
        auditEventId?: string;
      } & ApiErrorPayload;

      if (!response.ok) {
        setErrorMessage(
          payload.error?.message ?? "Unable to record evidence decision.",
        );
        return;
      }

      setStatusMessage(
        `Competence evidence "${selectedEntry.item.title}" marked ${decision}. Audit log recorded and applicant notified.`,
      );
      setReason("");
      if (decision !== "Revoked") {
        setDecidedCountInSession((c) => c + 1);
      }
      await refreshQueue(null);
    } catch {
      setErrorMessage("Network error while submitting evidence decision.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleScreeningDecision(decision: "Clear" | "KeepHeld") {
    if (!selectedEntry || selectedEntry.kind !== "screening") return;
    setErrorMessage(null);
    setStatusMessage(null);

    if (!hasValidReason) {
      setErrorMessage(
        `Enter a decision reason of at least ${DECISION_REASON_MIN_LENGTH} characters.`,
      );
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(
        `/api/admin/queue/screenings/${encodeURIComponent(selectedEntry.item.id)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            decision,
            reason: normalizedReason,
          }),
        },
      );

      const payload = (await response.json()) as {
        published?: boolean;
        auditEventId?: string;
      } & ApiErrorPayload;

      if (!response.ok) {
        setErrorMessage(
          payload.error?.message ?? "Unable to record PRD screening decision.",
        );
        return;
      }

      setStatusMessage(
        decision === "Clear"
          ? `PRD v${selectedEntry.item.prdVersionNumber} of "${selectedEntry.item.projectTitle}" cleared and published. Audit log recorded and Client notified by email and in-app.`
          : `PRD v${selectedEntry.item.prdVersionNumber} of "${selectedEntry.item.projectTitle}" kept held. Audit log recorded and Client notified by email and in-app.`,
      );
      setReason("");
      setDecidedCountInSession((c) => c + 1);
      await refreshQueue(null);
    } catch {
      setErrorMessage("Network error while submitting PRD screening decision.");
    } finally {
      setSubmitting(false);
    }
  }

  function selectEntry(key: string) {
    setSelectedKey(key);
    setReason("");
    setErrorMessage(null);
  }

  function switchSection(next: QueueSection) {
    setSectionTab(next);
    const entries =
      next === "pending"
        ? pendingEntries
        : next === "held"
          ? heldEntries
          : approvedEntries;
    setSelectedKey(entries[0]?.key ?? null);
    setErrorMessage(null);
  }

  /** Arrow / Home / End move through the queue spine and open the item beside it. */
  function handleSpineKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) {
    const last = visibleEntries.length - 1;
    let nextIndex: number;
    if (event.key === "ArrowDown") nextIndex = Math.min(last, index + 1);
    else if (event.key === "ArrowUp") nextIndex = Math.max(0, index - 1);
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = last;
    else return;

    event.preventDefault();
    const target = visibleEntries[nextIndex];
    if (!target || nextIndex === index) return;
    selectEntry(target.key);
    spineListRef.current
      ?.querySelectorAll<HTMLButtonElement>("button[data-queue-item]")
      [nextIndex]?.focus();
  }

  const sectionTabs: ReadonlyArray<{
    id: QueueSection;
    label: string;
    count: number;
  }> = [
    { id: "pending", label: "All", count: queue.counts.totalPending },
    { id: "held", label: "Held", count: heldEntries.length },
    { id: "approved", label: "Approved", count: queue.approvedEvidences.length },
  ];

  const emptySpineCopy =
    sectionTab === "pending"
      ? "No pending identity declarations, competence evidence, or held PRD postings awaiting review."
      : sectionTab === "held"
        ? "No held PRD postings awaiting review."
        : "No approved competence evidence records available.";

  const reasonPlaceholder =
    selectedEntry?.kind === "evidence"
      ? "Explain why this credential is approved, rejected, or revoked…"
      : selectedEntry?.kind === "identity"
        ? "Confirm synthetic MOCK-* compliance or explain rejection…"
        : "Explain why this held PRD version is cleared for publication or kept held…";

  return (
    <>
      {/* Review queue spine: 268px column from md up, one-line progress header on phones */}
      <aside
        aria-label="Review queue"
        className="w-full shrink-0 border-b border-[var(--color-hairline)] bg-[var(--color-surface)] px-4 py-4 md:sticky md:top-0 md:flex md:h-screen md:w-[268px] md:flex-col md:overflow-y-auto md:border-r md:border-b-0 md:py-5 md:pr-0 md:pl-3"
      >
        <div className="md:pr-4 md:pl-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-[var(--color-muted)]">
              {formatOldestAge(pendingEntries)}
            </p>
            <button
              type="button"
              onClick={() => void refreshQueue()}
              disabled={refreshing}
              aria-label="Refresh review queue"
              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg px-2 text-xs text-[var(--color-muted)] transition-colors hover:bg-[var(--color-canvas)] hover:text-[var(--color-ink)] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              <span>{refreshing ? "Refreshing…" : "Refresh"}</span>
            </button>
          </div>
          <h2 className="mt-1 text-[15px] font-medium text-[var(--color-ink)] tabular-nums">
            Review queue · {queue.counts.totalPending} open
          </h2>

          {/* Phone: horizontal silk meter of decisions made this session */}
          <div
            role="progressbar"
            aria-label="Queue items decided this session"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progressPercent}
            className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--color-track)] md:hidden"
          >
            <div
              className="h-full rounded-full transition-[width] duration-300"
              style={{ width: `${progressPercent}%`, backgroundImage: SILK_HORIZONTAL }}
            />
          </div>

          {/* Queue views: All, Held, Approved */}
          <div
            role="group"
            aria-label="Queue view"
            className="mt-3 grid grid-cols-3 gap-1 rounded-lg bg-[var(--color-canvas)] p-1"
          >
            {sectionTabs.map((tab) => {
              const isActive = sectionTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => switchSection(tab.id)}
                  className={`min-h-[36px] min-w-0 rounded-md px-1.5 text-xs font-medium tabular-nums transition-colors ${
                    isActive
                      ? "border border-[var(--color-hairline)] bg-[var(--color-surface)] text-[var(--color-ink)]"
                      : "border border-transparent text-[var(--color-muted)] hover:text-[var(--color-ink)]"
                  }`}
                >
                  {tab.label} ({tab.count})
                </button>
              );
            })}
          </div>

          {/* Phone: queue item picker */}
          {visibleEntries.length > 0 ? (
            <div className="mt-3 md:hidden">
              <label htmlFor="mobile-queue-select" className={SECTION_LABEL_CLASS}>
                Queue item
              </label>
              <select
                id="mobile-queue-select"
                value={selectedEntry?.key ?? ""}
                onChange={(e) => selectEntry(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-lg border border-[var(--color-field-border)] bg-[var(--color-surface)] px-3 py-2 text-base text-[var(--color-ink)] sm:text-sm"
              >
                {visibleEntries.map((entry) => (
                  <option key={entry.key} value={entry.key}>
                    {entry.kind === "evidence"
                      ? `Evidence · ${entry.item.applicant.displayName}`
                      : entry.kind === "identity"
                        ? `Identity · ${entry.item.applicant.displayName}`
                        : `Held PRD · ${entry.item.projectTitle} (v${entry.item.prdVersionNumber})`}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <p className="mt-3 text-xs leading-relaxed text-[var(--color-muted)] md:hidden">
              {emptySpineCopy}
            </p>
          )}
        </div>

        {/* Desktop: vertical spine with the 3px silk thread */}
        <div className="mt-4 hidden flex-1 md:block">
          {visibleEntries.length === 0 ? (
            <p className="pr-4 pl-2 text-xs leading-relaxed text-[var(--color-muted)]">
              {emptySpineCopy}
            </p>
          ) : (
            <div className="relative">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-3 bottom-3 left-[14.5px] w-[3px] rounded-full bg-[var(--color-track)]"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-3 left-[14.5px] w-[3px] rounded-full transition-[height] duration-300"
                style={{
                  height:
                    progressPercent > 0
                      ? `calc(${Math.max(8, progressPercent)}% - 12px)`
                      : "12px",
                  backgroundImage: SILK_VERTICAL,
                }}
              />
              <p id="queue-spine-hint" className="sr-only">
                Use the up and down arrow keys to move through the queue.
              </p>
              <ol
                ref={spineListRef}
                aria-label="Queue items"
                aria-describedby="queue-spine-hint"
                className="relative space-y-0.5"
              >
                {visibleEntries.map((entry, index) => {
                  const isCurrent = selectedEntry?.key === entry.key;
                  const isApprovedTab = sectionTab === "approved";
                  const titleLine =
                    entry.kind === "evidence"
                      ? `Evidence · ${entry.item.applicant.displayName}`
                      : entry.kind === "identity"
                        ? `Identity · ${entry.item.applicant.displayName}`
                        : `Held PRD · ${entry.item.projectTitle}`;
                  const subline =
                    entry.kind === "evidence"
                      ? entry.item.title
                      : entry.kind === "identity"
                        ? entry.item.reference
                        : `v${entry.item.prdVersionNumber} · ${entry.item.client.displayName}`;

                  return (
                    <li
                      key={entry.key}
                      className={`relative rounded-l-lg transition-colors ${
                        isCurrent ? "bg-[var(--color-accent-soft)]" : ""
                      }`}
                    >
                      <button
                        type="button"
                        data-queue-item
                        onClick={() => selectEntry(entry.key)}
                        onKeyDown={(event) => handleSpineKeyDown(event, index)}
                        aria-current={isCurrent ? "step" : undefined}
                        className="flex min-h-[44px] w-full items-start gap-2.5 rounded-l-lg py-2 pr-3.5 pl-2 text-left transition-colors hover:bg-[var(--color-canvas)]/70"
                      >
                        <span
                          aria-hidden="true"
                          className={`relative z-10 mt-0.5 h-4 w-4 shrink-0 rounded-full border-2 border-white ${
                            isCurrent || isApprovedTab
                              ? "bg-[var(--color-accent)] ring-1 ring-[var(--color-accent)]"
                              : "bg-white ring-1 ring-[var(--color-line-strong)]"
                          }`}
                        />
                        <span className="min-w-0 flex-1">
                          <span
                            className={`block truncate text-[13px] leading-snug ${
                              isCurrent
                                ? "font-medium text-[var(--color-ink)]"
                                : "font-normal text-[var(--color-slate)]"
                            }`}
                          >
                            {titleLine}
                          </span>
                          <span className="mt-0.5 block truncate text-[11.5px] text-[var(--color-muted)]">
                            {subline}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </div>
          )}
        </div>

        {/* Desktop spine footer: per-kind counts and the audit log */}
        <div className="mt-5 hidden border-t border-[var(--color-hairline)] pt-4 pr-4 pl-2 md:block">
          <dl className="space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[var(--color-muted)]">Identity pending</dt>
              <dd className="font-medium text-[var(--color-ink)] tabular-nums">
                {queue.counts.pendingIdentity}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[var(--color-muted)]">Evidence pending</dt>
              <dd className="font-medium text-[var(--color-ink)] tabular-nums">
                {queue.counts.pendingEvidence}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[var(--color-muted)]">Held postings</dt>
              <dd className="font-medium text-[var(--color-ink)] tabular-nums">
                {queue.counts.heldScreenings ?? heldEntries.length}
              </dd>
            </div>
          </dl>
          <Link
            href="/admin/audit"
            className="mt-4 flex min-h-[40px] items-center justify-between rounded-lg border border-[var(--color-hairline)] bg-[var(--color-canvas)] px-3 py-2 text-xs font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-accent-soft)]"
          >
            <span className="inline-flex items-center gap-2">
              <ScrollText
                className="h-3.5 w-3.5 text-[var(--color-accent)]"
                aria-hidden="true"
              />
              Audit log &amp; CSV export
            </span>
            <span aria-hidden="true">&rarr;</span>
          </Link>
        </div>
      </aside>

      {/* Split-pane work area: audited viewer beside the reason-required decision panel */}
      <main
        id="admin-main"
        tabIndex={-1}
        className="min-w-0 flex-1 px-4 pt-5 pb-[calc(88px+env(safe-area-inset-bottom,0px))] sm:px-7 sm:pt-7 md:pb-8"
      >
        <div className="mx-auto max-w-6xl space-y-5">
          <header className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3 border-b border-[var(--color-hairline)] pb-4">
            <div className="min-w-0">
              <h1 className="text-2xl font-medium tracking-tight text-[var(--color-ink)]">
                Verification review queue
              </h1>
              <p className="mt-1 truncate text-sm text-[var(--color-muted)]">
                Signed in as {adminName}
                <span className="hidden sm:inline"> ({adminEmail})</span>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Link href="/admin/audit" className={BUTTON_SECONDARY_CLASS}>
                <ScrollText className="h-4 w-4 text-[var(--color-accent)]" aria-hidden="true" />
                <span>Audit log</span>
              </Link>
              <div className="md:hidden">
                <SignOutButton />
              </div>
            </div>
          </header>

          {/* Audit policy notice */}
          <section
            aria-label="Audit logging notice"
            className="flex items-start gap-3 rounded-xl border border-[var(--color-accent-line)] bg-[var(--color-accent-soft)] px-4 py-3 text-sm text-[var(--color-ink)]"
          >
            <Eye
              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-accent-ink)]"
              aria-hidden="true"
            />
            <p className="leading-relaxed">
              <strong className="font-medium">Audited workspace.</strong>{" "}
              Opening a competence evidence file streams directly from private
              object storage and records an immutable{" "}
              <code className="font-medium">EVIDENCE_VIEWED</code> event. Every
              approve, reject, or revoke decision requires a written reason.
            </p>
          </section>

          {errorMessage ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-[var(--color-fail-line)] bg-[var(--color-fail-surface)] px-4 py-3 text-sm text-[var(--color-fail)]"
            >
              <XCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          ) : null}

          {statusMessage ? (
            <div
              role="status"
              aria-live="polite"
              className="flex items-start gap-2.5 rounded-xl border border-[var(--color-ok-line)] bg-[var(--color-ok-surface)] px-4 py-3 text-sm text-[var(--color-ok)]"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{statusMessage}</span>
            </div>
          ) : null}

          {!selectedEntry ? (
            <section className={`${PANEL_CLASS} px-6 py-10 text-center`}>
              <ClipboardList
                className="mx-auto h-7 w-7 text-[var(--color-accent)]"
                aria-hidden="true"
              />
              <h2 className="mt-3 text-base font-medium text-[var(--color-ink)]">
                {sectionTab === "pending"
                  ? "Review queue is clear"
                  : sectionTab === "held"
                    ? "No held PRD postings"
                    : "No approved competence credentials"}
              </h2>
              <p className="mx-auto mt-1.5 max-w-md text-sm text-[var(--color-muted)]">
                {sectionTab === "pending"
                  ? "All pending identity declarations, competence evidence uploads, and held PRD postings have been reviewed."
                  : sectionTab === "held"
                    ? "No PRD versions are currently held by CAP-07 screening."
                    : "Approved competence credentials will appear here for inspection or revocation if needed."}
              </p>
              <div className="mt-5 flex justify-center">
                <Link
                  href="/admin/audit"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[var(--color-accent)] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[var(--color-accent-hover)]"
                >
                  <FileCheck2 className="h-4 w-4" aria-hidden="true" />
                  <span>Open purpose-gated audit log</span>
                </Link>
              </div>
            </section>
          ) : (
            <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
              {/* Left pane: evidence viewer, synthetic identity dossier, or held PRD */}
              {selectedEntry.kind === "evidence" ? (
                <section
                  aria-label="Inline competence evidence viewer"
                  className={`${PANEL_CLASS} min-w-0 space-y-4 p-4 sm:p-5`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--color-hairline)] pb-3.5">
                    <div className="min-w-0">
                      <p className="text-xs break-words text-[var(--color-muted)]">
                        {selectedEntry.item.applicant.displayName} ·{" "}
                        {selectedEntry.item.applicant.email}
                      </p>
                      <h2 className="mt-0.5 text-lg font-medium break-words text-[var(--color-ink)]">
                        {selectedEntry.item.title}
                      </h2>
                      <p className="mt-0.5 text-xs break-all text-[var(--color-muted)]">
                        {selectedEntry.item.fileName} ·{" "}
                        {formatFileSize(selectedEntry.item.fileSize)}
                      </p>
                    </div>
                    <a
                      href={selectedEntry.item.fileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={BUTTON_SECONDARY_CLASS}
                    >
                      <span>Open raw stream</span>
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="sr-only">(opens in a new tab)</span>
                    </a>
                  </div>

                  {/* Inline viewer streaming directly from /api/evidence/[id]/file */}
                  <div className="overflow-hidden rounded-lg border border-[var(--color-line-strong)] bg-[var(--color-canvas)]">
                    {selectedEntry.item.fileMime === "application/pdf" ? (
                      <iframe
                        key={selectedEntry.item.id}
                        src={selectedEntry.item.fileUrl}
                        title={`${selectedEntry.item.title} PDF preview`}
                        className="h-[min(560px,70vh)] w-full bg-white"
                      />
                    ) : (
                      <div className="flex min-h-[280px] items-center justify-center p-3 sm:min-h-[380px] sm:p-4">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          key={selectedEntry.item.id}
                          src={selectedEntry.item.fileUrl}
                          alt={`${selectedEntry.item.title} uploaded by ${selectedEntry.item.applicant.displayName}`}
                          className="max-h-[560px] max-w-full rounded border border-[var(--color-hairline)] bg-white object-contain"
                        />
                      </div>
                    )}
                  </div>

                  {selectedEntry.item.skills.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <span className={SECTION_LABEL_CLASS}>Skills claimed</span>
                      <ul className="flex flex-wrap gap-1.5">
                        {selectedEntry.item.skills.map((skill) => (
                          <li
                            key={skill}
                            className="inline-flex items-center rounded-full border border-[var(--color-hairline)] bg-[var(--color-canvas)] px-2.5 py-0.5 text-xs text-[var(--color-ink)]"
                          >
                            {skill}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </section>
              ) : selectedEntry.kind === "identity" ? (
                <section
                  aria-label="Synthetic identity inspection"
                  className={`${PANEL_CLASS} min-w-0 space-y-5 p-4 sm:p-6`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--color-hairline)] pb-4">
                    <div className="flex min-w-0 items-start gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--color-accent-soft)] text-[var(--color-accent-ink)]">
                        <UserCheck className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs text-[var(--color-muted)]">
                          Synthetic MOCK-* identity declaration
                        </p>
                        <h2 className="mt-0.5 text-lg font-medium break-words text-[var(--color-ink)]">
                          {selectedEntry.item.applicant.displayName}
                        </h2>
                        <p className="text-xs break-words text-[var(--color-muted)]">
                          {selectedEntry.item.applicant.email}
                        </p>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-warn-surface)] px-2.5 py-0.5 text-xs font-medium text-[var(--color-warn)]">
                      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />
                      Synthetic only
                    </span>
                  </div>

                  <div className="rounded-lg border border-[var(--color-accent-line)] bg-[var(--color-accent-soft)] p-4">
                    <p className={SECTION_LABEL_CLASS}>Submitted reference</p>
                    <p className="mt-1 text-xl font-medium tracking-tight break-all text-[var(--color-ink)] tabular-nums">
                      {selectedEntry.item.reference}
                    </p>
                    <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-ok)]">
                      <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                      Applicant explicitly confirmed synthetic declaration
                    </p>
                  </div>

                  <dl className="divide-y divide-[var(--color-hairline)] text-sm">
                    <DetailRow label="Active role">
                      {selectedEntry.item.applicant.activeRole ?? "Unassigned"}
                    </DetailRow>
                    <DetailRow label="Freelancer profile">
                      {selectedEntry.item.applicant.freelancerProfileStatus ?? "None"}
                    </DetailRow>
                    <DetailRow label="Client profile">
                      {selectedEntry.item.applicant.clientProfileStatus ?? "None"}
                    </DetailRow>
                    <DetailRow label="Submitted">
                      {formatDateTime(selectedEntry.item.createdAt)}
                    </DetailRow>
                  </dl>

                  <div className="flex items-start gap-2.5 rounded-lg border border-[var(--color-warn-line)] bg-[var(--color-warn-surface)] p-3.5 text-xs leading-relaxed text-[var(--color-warn)]">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <p>
                      Academic policy check: verify that the reference strictly
                      matches synthetic <code>MOCK-*</code> syntax and never
                      contains real government identity numbers.
                    </p>
                  </div>
                </section>
              ) : (
                <section
                  aria-label="Held PRD posting inspection"
                  className={`${PANEL_CLASS} min-w-0 space-y-5 p-4 sm:p-6`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--color-hairline)] pb-4">
                    <div className="flex min-w-0 items-start gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--color-warn-surface)] text-[var(--color-warn)]">
                        <FileWarning className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs text-[var(--color-muted)]">
                          Held PRD posting · v{selectedEntry.item.prdVersionNumber}
                        </p>
                        <h2 className="mt-0.5 text-lg font-medium break-words text-[var(--color-ink)]">
                          {selectedEntry.item.projectTitle}
                        </h2>
                        <p className="text-xs break-words text-[var(--color-muted)]">
                          {selectedEntry.item.client.displayName} ·{" "}
                          {selectedEntry.item.client.email}
                        </p>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-fail-surface)] px-2.5 py-0.5 text-xs font-medium text-[var(--color-fail)]">
                      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />
                      Held · CAP-07
                    </span>
                  </div>

                  {selectedEntry.item.supersededByPublished ? (
                    <div
                      role="status"
                      className="flex items-start gap-2.5 rounded-lg border border-[var(--color-warn-line)] bg-[var(--color-warn-surface)] p-3.5 text-xs leading-relaxed text-[var(--color-warn)]"
                    >
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                      <p>
                        Newer version{" "}
                        <strong>
                          v{selectedEntry.item.currentPublishedVersionNumber}
                        </strong>{" "}
                        is already Published. Clearing v
                        {selectedEntry.item.prdVersionNumber} cannot supersede a
                        newer published version; choose <strong>Keep Held</strong>{" "}
                        with a reason to close this review item.
                      </p>
                    </div>
                  ) : null}

                  {/* CAP-07 signal strip */}
                  <dl className="grid grid-cols-1 gap-3 border-y border-[var(--color-hairline)] py-3.5 sm:grid-cols-3">
                    <div>
                      <dt className={SECTION_LABEL_CLASS}>CAP-07 risk score</dt>
                      <dd className="mt-1 text-lg font-medium text-[var(--color-ink)] tabular-nums">
                        {selectedEntry.item.riskScore !== null
                          ? `${selectedEntry.item.riskScore} / 100`
                          : "—"}
                      </dd>
                    </div>
                    <div>
                      <dt className={SECTION_LABEL_CLASS}>Model confidence</dt>
                      <dd className="mt-1 text-lg font-medium text-[var(--color-ink)] tabular-nums">
                        {selectedEntry.item.confidence !== null
                          ? `${Math.round(selectedEntry.item.confidence * 100)}%`
                          : "—"}
                      </dd>
                    </div>
                    <div>
                      <dt className={SECTION_LABEL_CLASS}>Deterministic flags</dt>
                      <dd className="mt-1 text-lg font-medium text-[var(--color-ink)] tabular-nums">
                        {selectedEntry.item.deterministicFlags.length}
                      </dd>
                    </div>
                  </dl>

                  {selectedEntry.item.summary ? (
                    <div>
                      <h3 className={SECTION_LABEL_CLASS}>CAP-07 screening summary</h3>
                      <p className="mt-1.5 text-sm leading-relaxed text-[var(--color-ink)]">
                        {selectedEntry.item.summary}
                      </p>
                    </div>
                  ) : null}

                  {selectedEntry.item.reasonCategories.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={SECTION_LABEL_CLASS}>Reason categories</span>
                      <ul className="flex flex-wrap gap-1.5">
                        {selectedEntry.item.reasonCategories.map((cat) => (
                          <li
                            key={cat}
                            className="inline-flex items-center rounded-full border border-[var(--color-fail-line)] bg-[var(--color-fail-surface)] px-2.5 py-0.5 text-xs font-medium text-[var(--color-fail)]"
                          >
                            {formatScreeningReasonCategory(cat)}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  {selectedEntry.item.deterministicFlags.length > 0 ? (
                    <div className="space-y-2">
                      <h3 className={SECTION_LABEL_CLASS}>Deterministic blocking flags</h3>
                      <ul className="space-y-1.5 text-xs text-[var(--color-ink)]">
                        {selectedEntry.item.deterministicFlags.map((flag, idx) => (
                          <li
                            key={`${flag.code}-${flag.field}-${idx}`}
                            className="rounded-lg border border-[var(--color-fail-line)] bg-[var(--color-fail-surface)] px-3 py-2 break-words"
                          >
                            <span className="font-medium text-[var(--color-fail)]">
                              {flag.code}
                            </span>{" "}
                            · <span className="font-medium">{flag.field}:</span>{" "}
                            {flag.message}
                            {flag.excerpt ? (
                              <span className="text-[var(--color-muted)]">
                                {" "}
                                (matched “{flag.excerpt}”)
                              </span>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  {/* Frozen PRD snapshot for Admin inspection */}
                  <div className="space-y-3 border-t border-[var(--color-hairline)] pt-4">
                    <h3 className={SECTION_LABEL_CLASS}>
                      Immutable PRD snapshot (v{selectedEntry.item.prdVersionNumber})
                    </h3>
                    <dl className="divide-y divide-[var(--color-hairline)] text-xs">
                      <DetailRow label="Category">
                        {selectedEntry.item.prdContent.category || "—"}
                      </DetailRow>
                      <DetailRow label="Budget">
                        <span className="tabular-nums">
                          {selectedEntry.item.prdContent.budgetPaisa !== null
                            ? formatPkr(selectedEntry.item.prdContent.budgetPaisa)
                            : "—"}
                        </span>
                      </DetailRow>
                      <DetailRow label="Deadline">
                        {selectedEntry.item.prdContent.deadline ?? "—"}
                      </DetailRow>
                    </dl>
                    {(
                      [
                        ["Goals", selectedEntry.item.prdContent.goals],
                        ["Deliverables", selectedEntry.item.prdContent.deliverables],
                        ["Out of scope", selectedEntry.item.prdContent.outOfScope],
                        ["Acceptance criteria", selectedEntry.item.prdContent.acceptanceCriteria],
                        ["Constraints", selectedEntry.item.prdContent.constraints],
                        ["Communication", selectedEntry.item.prdContent.communication],
                      ] as const
                    )
                      .filter(([, text]) => Boolean(text))
                      .map(([label, text]) => (
                        <div key={label} className="text-xs">
                          <p className="font-medium text-[var(--color-ink)]">{label}</p>
                          <p className="mt-0.5 leading-relaxed break-words whitespace-pre-wrap text-[var(--color-slate)]">
                            {text}
                          </p>
                        </div>
                      ))}
                  </div>
                </section>
              )}

              {/* Right pane: decision panel with a mandatory reason */}
              <section
                aria-labelledby="admin-decision-heading"
                className={`${PANEL_CLASS} min-w-0 p-4 sm:p-5 xl:sticky xl:top-6`}
              >
                <div className="flex items-center justify-between gap-2">
                  <h2
                    id="admin-decision-heading"
                    className="text-base font-medium text-[var(--color-ink)]"
                  >
                    Decision
                  </h2>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      selectedEntry.kind === "screening"
                        ? "bg-[var(--color-fail-surface)] text-[var(--color-fail)]"
                        : selectedEntry.item.status === "Approved"
                          ? "bg-[var(--color-ok-surface)] text-[var(--color-ok)]"
                          : "bg-[var(--color-neutral-surface)] text-[var(--color-slate)]"
                    }`}
                  >
                    <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />
                    {selectedEntry.kind === "screening"
                      ? selectedEntry.item.outcome
                      : selectedEntry.item.status}
                  </span>
                </div>

                {selectedEntry.kind === "evidence" ? (
                  <dl className="mt-3 divide-y divide-[var(--color-hairline)] border-b border-[var(--color-hairline)] text-xs">
                    <DetailRow label="File type">
                      {mimeLabel(selectedEntry.item.fileMime)}
                    </DetailRow>
                    <DetailRow label="Issuer">{selectedEntry.item.issuer}</DetailRow>
                    <DetailRow label="Issue date">{selectedEntry.item.issueDate}</DetailRow>
                    <DetailRow label="Expiry">
                      {selectedEntry.item.expiryDate ?? "No expiry"}
                    </DetailRow>
                    {selectedEntry.item.reference ? (
                      <DetailRow label="Credential ID">
                        {selectedEntry.item.reference}
                      </DetailRow>
                    ) : null}
                    {selectedEntry.item.issuerScore ? (
                      <DetailRow label="Score">{selectedEntry.item.issuerScore}</DetailRow>
                    ) : null}
                    <DetailRow label="Points impact">
                      {selectedEntry.item.status === "Pending"
                        ? selectedEntry.item.approvedUnexpiredCount < 4
                          ? `+5 (${selectedEntry.item.approvedUnexpiredCount + 1} of 4 cap)`
                          : "At 4-certificate cap (20 pts)"
                        : `${Math.min(4, selectedEntry.item.approvedUnexpiredCount)} of 4 active`}
                    </DetailRow>
                  </dl>
                ) : selectedEntry.kind === "identity" ? (
                  <dl className="mt-3 divide-y divide-[var(--color-hairline)] border-b border-[var(--color-hairline)] text-xs">
                    <DetailRow label="Reference">{selectedEntry.item.reference}</DetailRow>
                    <DetailRow label="Credit bonus">
                      {selectedEntry.item.applicant.freelancerProfileStatus === "Active"
                        ? "+2 credits on approval"
                        : "Applies once Freelancer activates"}
                    </DetailRow>
                  </dl>
                ) : (
                  <dl className="mt-3 divide-y divide-[var(--color-hairline)] border-b border-[var(--color-hairline)] text-xs">
                    <DetailRow label="PRD version">
                      v{selectedEntry.item.prdVersionNumber}
                    </DetailRow>
                    <DetailRow label="Risk score">
                      {selectedEntry.item.riskScore !== null
                        ? `${selectedEntry.item.riskScore} / 100`
                        : "—"}
                    </DetailRow>
                    <DetailRow label="Published version">
                      {selectedEntry.item.currentPublishedVersionNumber !== null
                        ? `v${selectedEntry.item.currentPublishedVersionNumber}`
                        : "None yet"}
                    </DetailRow>
                  </dl>
                )}

                <div className="mt-4 space-y-1.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <label
                      htmlFor="admin-decision-reason"
                      className="text-xs font-medium text-[var(--color-ink)]"
                    >
                      Reason (required)
                    </label>
                    <span
                      id="admin-decision-reason-count"
                      className={`text-[11px] tabular-nums ${
                        hasValidReason
                          ? "text-[var(--color-ok)]"
                          : "text-[var(--color-muted)]"
                      }`}
                    >
                      {normalizedReason.length}/{DECISION_REASON_MIN_LENGTH}+
                      <span className="sr-only"> characters</span>
                    </span>
                  </div>
                  <textarea
                    id="admin-decision-reason"
                    rows={4}
                    value={reason}
                    required
                    onChange={(e) => setReason(e.target.value)}
                    placeholder={reasonPlaceholder}
                    aria-describedby="admin-decision-reason-hint admin-decision-reason-count"
                    className="w-full resize-y rounded-lg border border-[var(--color-field-border)] bg-[var(--color-surface)] px-3 py-2 text-base leading-relaxed text-[var(--color-ink)] placeholder:text-[var(--color-muted)] sm:text-sm"
                  />
                  <p
                    id="admin-decision-reason-hint"
                    className="text-[11.5px] leading-relaxed text-[var(--color-muted)]"
                  >
                    {hasValidReason
                      ? "Reason recorded with the decision in the audit log."
                      : `Write at least ${DECISION_REASON_MIN_LENGTH} characters to enable the decision buttons.`}
                  </p>
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  {selectedEntry.kind === "screening" ? (
                    <>
                      <button
                        type="button"
                        disabled={
                          submitting ||
                          !hasValidReason ||
                          selectedEntry.item.supersededByPublished
                        }
                        onClick={() => void handleScreeningDecision("Clear")}
                        className={BUTTON_PRIMARY_CLASS}
                      >
                        {submitting ? "Saving…" : "Clear & Publish"}
                      </button>
                      <button
                        type="button"
                        disabled={submitting || !hasValidReason}
                        onClick={() => void handleScreeningDecision("KeepHeld")}
                        className={BUTTON_REJECT_CLASS}
                      >
                        Keep Held
                      </button>
                    </>
                  ) : selectedEntry.kind === "identity" ? (
                    <>
                      <button
                        type="button"
                        disabled={submitting || !hasValidReason}
                        onClick={() => void handleIdentityDecision("Approved")}
                        className={BUTTON_PRIMARY_CLASS}
                      >
                        {submitting ? "Saving…" : "Approve"}
                      </button>
                      <button
                        type="button"
                        disabled={submitting || !hasValidReason}
                        onClick={() => void handleIdentityDecision("Rejected")}
                        className={BUTTON_REJECT_CLASS}
                      >
                        Reject
                      </button>
                    </>
                  ) : selectedEntry.item.status === "Pending" ? (
                    <>
                      <button
                        type="button"
                        disabled={submitting || !hasValidReason}
                        onClick={() => void handleEvidenceDecision("Approved")}
                        className={BUTTON_PRIMARY_CLASS}
                      >
                        {submitting ? "Saving…" : "Approve"}
                      </button>
                      <button
                        type="button"
                        disabled={submitting || !hasValidReason}
                        onClick={() => void handleEvidenceDecision("Rejected")}
                        className={BUTTON_REJECT_CLASS}
                      >
                        Reject
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      disabled={submitting || !hasValidReason}
                      onClick={() => void handleEvidenceDecision("Revoked")}
                      className="inline-flex min-h-[44px] w-full items-center justify-center rounded-lg border border-[var(--color-fail-line)] bg-[var(--color-fail-surface)] px-4 py-2 text-sm font-medium text-[var(--color-fail)] transition-colors hover:border-[var(--color-fail)] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {submitting ? "Revoking…" : "Revoke approved evidence"}
                    </button>
                  )}
                </div>
              </section>
            </div>
          )}
        </div>
      </main>
    </>
  );
}
