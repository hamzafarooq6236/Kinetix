"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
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
  const [sectionTab, setSectionTab] = useState<"pending" | "held" | "approved">("pending");
  const [decidedCountInSession, setDecidedCountInSession] = useState(0);
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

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

  return (
    <>
      {/* Left 268px white review queue spine */}
      <aside
        aria-label="Review queue items"
        className="w-full shrink-0 border-b border-[var(--color-hairline)] bg-[var(--color-surface)] px-4 py-4 md:sticky md:top-0 md:flex md:h-screen md:w-[268px] md:flex-col md:overflow-y-auto md:border-r md:border-b-0 md:py-5 md:pr-0 md:pl-5"
      >
        {/* Spine header */}
        <div className="pr-0 md:pr-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-[var(--color-muted)]">
              {formatOldestAge(pendingEntries)}
            </p>
            <button
              type="button"
              onClick={() => void refreshQueue()}
              disabled={refreshing}
              aria-label="Refresh review queue"
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs text-[var(--color-muted)] hover:bg-[var(--color-canvas)] hover:text-[var(--color-rail)] disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              <span>Refresh</span>
            </button>
          </div>
          <div className="mt-1 flex items-center justify-between gap-2">
            <h2 className="text-[15px] font-medium text-[var(--color-rail)]">
              Review queue · {queue.counts.totalPending} open
            </h2>
          </div>

          {/* Mobile compact progress strip */}
          <div
            aria-hidden="true"
            className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--color-track)] md:hidden"
          >
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${progressPercent}%`,
                backgroundImage:
                  "linear-gradient(90deg, #7FD8D0 0%, #C9B8F0 52%, #5B4FD6 100%)",
              }}
            />
          </div>

          {/* Queue view tabs: Pending, Held Postings, Approved */}
          <div className="mt-3 flex gap-1 rounded-lg bg-[var(--color-canvas)] p-1 text-xs">
            <button
              type="button"
              onClick={() => {
                setSectionTab("pending");
                setSelectedKey(pendingEntries[0]?.key ?? null);
                setErrorMessage(null);
              }}
              className={`flex-1 rounded-md px-1.5 py-1 font-medium transition-colors ${
                sectionTab === "pending"
                  ? "bg-white text-[var(--color-rail)] shadow-xs"
                  : "text-[var(--color-muted)] hover:text-[var(--color-ink)]"
              }`}
            >
              All ({queue.counts.totalPending})
            </button>
            <button
              type="button"
              onClick={() => {
                setSectionTab("held");
                setSelectedKey(heldEntries[0]?.key ?? null);
                setErrorMessage(null);
              }}
              className={`flex-1 rounded-md px-1.5 py-1 font-medium transition-colors ${
                sectionTab === "held"
                  ? "bg-white text-[var(--color-rail)] shadow-xs"
                  : "text-[var(--color-muted)] hover:text-[var(--color-ink)]"
              }`}
            >
              Held ({heldEntries.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setSectionTab("approved");
                setSelectedKey(approvedEntries[0]?.key ?? null);
                setErrorMessage(null);
              }}
              className={`flex-1 rounded-md px-1.5 py-1 font-medium transition-colors ${
                sectionTab === "approved"
                  ? "bg-white text-[var(--color-rail)] shadow-xs"
                  : "text-[var(--color-muted)] hover:text-[var(--color-ink)]"
              }`}
            >
              Approved ({queue.approvedEvidences.length})
            </button>
          </div>

          {/* Mobile queue selector */}
          {visibleEntries.length > 0 ? (
            <div className="mt-3 md:hidden">
              <label htmlFor="mobile-queue-select" className="sr-only">
                Select queue item
              </label>
              <select
                id="mobile-queue-select"
                value={selectedEntry?.key ?? ""}
                onChange={(e) => {
                  setSelectedKey(e.target.value);
                  setReason("");
                  setErrorMessage(null);
                }}
                className="w-full rounded-lg border border-[#D7D9E3] bg-white px-3 py-2 text-sm text-[var(--color-ink)]"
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
          ) : null}
        </div>

        {/* Desktop vertical spine with 3px silk thread */}
        <div className="mt-4 hidden flex-1 md:block">
          {visibleEntries.length === 0 ? (
            <p className="pr-4 text-xs leading-relaxed text-[var(--color-muted)]">
              {sectionTab === "pending"
                ? "No pending identity declarations, competence evidence, or held PRD postings awaiting review."
                : sectionTab === "held"
                  ? "No held PRD postings awaiting review."
                  : "No approved competence evidence records available."}
            </p>
          ) : (
            <ol className="relative space-y-1">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-3 bottom-3 left-[6.5px] w-[3px] rounded-full bg-[var(--color-track)]"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-3 left-[6.5px] w-[3px] rounded-full transition-all duration-300"
                style={{
                  height:
                    progressPercent > 0
                      ? `calc(${Math.max(8, progressPercent)}% - 12px)`
                      : "12px",
                  backgroundImage:
                    "linear-gradient(180deg, #7FD8D0 0%, #C9B8F0 52%, #5B4FD6 100%)",
                }}
              />

              {visibleEntries.map((entry) => {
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
                      onClick={() => {
                        setSelectedKey(entry.key);
                        setReason("");
                        setErrorMessage(null);
                      }}
                      aria-current={isCurrent ? "step" : undefined}
                      className="flex w-full items-start gap-2.5 py-2 pr-3.5 pl-0 text-left hover:bg-[var(--color-canvas)]/70 focus-visible:outline-2 focus-visible:outline-[var(--color-accent)]"
                    >
                      <span
                        aria-hidden="true"
                        className={`relative z-10 mt-0.5 h-4 w-4 shrink-0 rounded-full border-2 border-white ${
                          isCurrent || isApprovedTab
                            ? "bg-[var(--color-accent)] ring-1 ring-[var(--color-accent)]"
                            : "bg-white ring-1 ring-[#D7D9E3]"
                        }`}
                      />
                      <span className="min-w-0 flex-1">
                        <span
                          className={`block truncate text-[13px] leading-snug ${
                            isCurrent
                              ? "font-medium text-[var(--color-rail)]"
                              : "font-normal text-[var(--color-ink)]"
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
          )}
        </div>

        {/* Spine footer links */}
        <div className="mt-5 hidden space-y-2.5 border-t border-[var(--color-hairline)] pt-4 pr-4 md:block">
          <div className="flex items-center justify-between text-xs text-[var(--color-muted)]">
            <span>Identity pending</span>
            <span className="font-medium text-[var(--color-rail)]">
              {queue.counts.pendingIdentity}
            </span>
          </div>
          <div className="flex items-center justify-between text-xs text-[var(--color-muted)]">
            <span>Evidence pending</span>
            <span className="font-medium text-[var(--color-rail)]">
              {queue.counts.pendingEvidence}
            </span>
          </div>
          <div className="flex items-center justify-between text-xs text-[var(--color-muted)]">
            <span>Held postings</span>
            <span className="font-medium text-[var(--color-rail)]">
              {queue.counts.heldScreenings ?? heldEntries.length}
            </span>
          </div>
          <Link
            href="/admin/audit"
            className="mt-2 flex items-center justify-between rounded-lg border border-[var(--color-hairline)] bg-[var(--color-canvas)] px-3 py-2 text-xs font-medium text-[var(--color-rail)] transition-colors hover:bg-[var(--color-accent-soft)]"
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

      {/* Main split-pane work area */}
      <main className="min-w-0 flex-1 px-4 py-5 sm:px-7 sm:py-7">
        <div className="mx-auto max-w-6xl space-y-5">
          <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--color-hairline)] pb-4">
            <div>
              <p className="text-xs font-medium tracking-[0.14em] text-[var(--color-accent)] uppercase">
                Admin Control Tower
              </p>
              <h1 className="mt-1 text-2xl font-medium tracking-tight text-[var(--color-rail)]">
                Verification review queue
              </h1>
            </div>
            <div className="flex items-center gap-3">
              <span className="hidden text-xs text-[var(--color-muted)] sm:inline">
                {adminName} ({adminEmail})
              </span>
              <Link
                href="/admin/audit"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D7D9E3] bg-white px-3 py-2 text-xs font-medium text-[var(--color-rail)] hover:bg-[var(--color-canvas)]"
              >
                <ScrollText className="h-3.5 w-3.5 text-[var(--color-accent)]" aria-hidden="true" />
                <span>Audit log</span>
              </Link>
              <SignOutButton />
            </div>
          </header>

          {/* Explicit audit event policy notice */}
          <section
            aria-label="Audit logging notice"
            className="flex items-start gap-3 rounded-xl border border-[#D9D4FA] bg-[var(--color-accent-soft)] px-4 py-3 text-sm text-[var(--color-rail)]"
          >
            <Eye
              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-accent)]"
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
              aria-live="polite"
              className="flex items-start gap-2.5 rounded-xl border border-[#f0c6cc] bg-[var(--color-fail-surface)] px-4 py-3 text-sm text-[var(--color-fail)]"
            >
              <XCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          ) : null}

          {statusMessage ? (
            <div
              role="status"
              aria-live="polite"
              className="flex items-start gap-2.5 rounded-xl border border-[#b9decb] bg-[var(--color-ok-surface)] px-4 py-3 text-sm text-[var(--color-ok)]"
            >
              <CheckCircle2
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span>{statusMessage}</span>
            </div>
          ) : null}

          {!selectedEntry ? (
            <section className="rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] p-8 text-center">
              <ClipboardList
                className="mx-auto h-7 w-7 text-[var(--color-accent)]"
                aria-hidden="true"
              />
              <h2 className="mt-3 text-base font-medium text-[var(--color-rail)]">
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
              <div className="mt-5 flex justify-center gap-3">
                <Link
                  href="/admin/audit"
                  className="inline-flex items-center gap-2 rounded-lg bg-[var(--color-accent)] px-4 py-2 text-sm font-medium text-white hover:opacity-90"
                >
                  <FileCheck2 className="h-4 w-4" aria-hidden="true" />
                  <span>Open purpose-gated audit log</span>
                </Link>
              </div>
            </section>
          ) : (
            <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[1fr_320px]">
              {/* Left pane: Inline Evidence Viewer OR Synthetic Identity Dossier */}
              {selectedEntry.kind === "evidence" ? (
                <section
                  aria-label="Inline competence evidence viewer"
                  className="space-y-4 rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--color-hairline)] pb-3.5">
                    <div>
                      <p className="text-xs font-medium text-[var(--color-muted)]">
                        {selectedEntry.item.applicant.displayName} ·{" "}
                        {selectedEntry.item.applicant.email}
                      </p>
                      <h2 className="mt-0.5 text-lg font-medium text-[var(--color-rail)]">
                        {selectedEntry.item.title}
                      </h2>
                      <p className="mt-0.5 text-xs text-[var(--color-muted)]">
                        {selectedEntry.item.fileName} ·{" "}
                        {formatFileSize(selectedEntry.item.fileSize)}
                      </p>
                    </div>
                    <a
                      href={selectedEntry.item.fileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#D7D9E3] bg-white px-3 py-1.5 text-xs font-medium text-[var(--color-rail)] hover:bg-[var(--color-canvas)]"
                    >
                      <span>Open raw stream</span>
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  </div>

                  {/* Inline viewer streaming directly from /api/evidence/[id]/file */}
                  <div className="overflow-hidden rounded-lg border border-[#D7D9E3] bg-[var(--color-canvas)]">
                    {selectedEntry.item.fileMime === "application/pdf" ? (
                      <iframe
                        key={selectedEntry.item.id}
                        src={selectedEntry.item.fileUrl}
                        title={`${selectedEntry.item.title} PDF preview`}
                        className="h-[560px] w-full bg-white"
                      />
                    ) : (
                      <div className="flex min-h-[380px] items-center justify-center p-4">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          key={selectedEntry.item.id}
                          src={selectedEntry.item.fileUrl}
                          alt={`${selectedEntry.item.title} uploaded by ${selectedEntry.item.applicant.displayName}`}
                          className="max-h-[560px] max-w-full rounded border border-[var(--color-hairline)] bg-white object-contain shadow-xs"
                        />
                      </div>
                    )}
                  </div>

                  {selectedEntry.item.skills.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <span className="text-xs font-medium text-[var(--color-muted)]">
                        Skills claimed:
                      </span>
                      {selectedEntry.item.skills.map((skill) => (
                        <span
                          key={skill}
                          className="inline-flex items-center rounded-full border border-[var(--color-hairline)] bg-[var(--color-canvas)] px-2.5 py-0.5 text-xs text-[var(--color-ink)]"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </section>
              ) : selectedEntry.kind === "identity" ? (
                <section
                  aria-label="Synthetic identity inspection"
                  className="space-y-5 rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] p-6"
                >
                  <div className="flex items-start justify-between gap-3 border-b border-[var(--color-hairline)] pb-4">
                    <div className="flex items-start gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--color-accent-soft)] text-[var(--color-accent)]">
                        <UserCheck className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div>
                        <p className="text-xs font-medium text-[var(--color-muted)]">
                          Synthetic MOCK-* identity declaration
                        </p>
                        <h2 className="mt-0.5 text-lg font-medium text-[var(--color-rail)]">
                          {selectedEntry.item.applicant.displayName}
                        </h2>
                        <p className="text-xs text-[var(--color-muted)]">
                          {selectedEntry.item.applicant.email}
                        </p>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-warn-surface)] px-2.5 py-0.5 text-xs font-medium text-[var(--color-warn)]">
                      Synthetic only
                    </span>
                  </div>

                  <div className="rounded-lg border border-[#D9D4FA] bg-[var(--color-accent-soft)] p-4">
                    <p className="text-xs font-medium tracking-[0.06em] text-[var(--color-muted)] uppercase">
                      Submitted reference
                    </p>
                    <p className="mt-1 font-mono text-xl font-medium tracking-tight text-[var(--color-rail)]">
                      {selectedEntry.item.reference}
                    </p>
                    <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-ok)]">
                      <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                      Applicant explicitly confirmed synthetic declaration
                    </p>
                  </div>

                  <dl className="divide-y divide-[var(--color-hairline)] text-sm">
                    <div className="flex items-center justify-between py-2.5">
                      <dt className="text-[var(--color-muted)]">Active role</dt>
                      <dd className="font-medium text-[var(--color-ink)]">
                        {selectedEntry.item.applicant.activeRole ?? "Unassigned"}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between py-2.5">
                      <dt className="text-[var(--color-muted)]">
                        Freelancer profile
                      </dt>
                      <dd className="font-medium text-[var(--color-ink)]">
                        {selectedEntry.item.applicant.freelancerProfileStatus ??
                          "None"}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between py-2.5">
                      <dt className="text-[var(--color-muted)]">
                        Client profile
                      </dt>
                      <dd className="font-medium text-[var(--color-ink)]">
                        {selectedEntry.item.applicant.clientProfileStatus ??
                          "None"}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between py-2.5">
                      <dt className="text-[var(--color-muted)]">Submitted</dt>
                      <dd className="font-medium text-[var(--color-ink)]">
                        {formatDateTime(selectedEntry.item.createdAt)}
                      </dd>
                    </div>
                  </dl>

                  <div className="flex items-start gap-2.5 rounded-lg bg-[var(--color-warn-surface)] p-3.5 text-xs leading-relaxed text-[var(--color-warn)]">
                    <ShieldAlert
                      className="mt-0.5 h-4 w-4 shrink-0"
                      aria-hidden="true"
                    />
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
                  className="space-y-5 rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] p-6"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--color-hairline)] pb-4">
                    <div className="flex items-start gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--color-warn-surface)] text-[var(--color-warn)]">
                        <FileWarning className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div>
                        <p className="text-xs font-medium text-[var(--color-muted)]">
                          Held PRD posting · v{selectedEntry.item.prdVersionNumber}
                        </p>
                        <h2 className="mt-0.5 text-lg font-medium text-[var(--color-rail)]">
                          {selectedEntry.item.projectTitle}
                        </h2>
                        <p className="text-xs text-[var(--color-muted)]">
                          {selectedEntry.item.client.displayName} ·{" "}
                          {selectedEntry.item.client.email}
                        </p>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-fail-surface)] px-2.5 py-0.5 text-xs font-medium text-[var(--color-fail)]">
                      Held · CAP-07
                    </span>
                  </div>

                  {selectedEntry.item.supersededByPublished ? (
                    <div
                      role="status"
                      className="flex items-start gap-2.5 rounded-lg border border-[#F0D9A6] bg-[var(--color-warn-surface)] p-3.5 text-xs leading-relaxed text-[var(--color-warn)]"
                    >
                      <AlertTriangle
                        className="mt-0.5 h-4 w-4 shrink-0"
                        aria-hidden="true"
                      />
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
                  <div className="grid grid-cols-1 gap-3 border-y border-[var(--color-hairline)] py-3.5 sm:grid-cols-3">
                    <div>
                      <p className="text-[11px] font-medium text-[var(--color-muted)] uppercase">
                        CAP-07 risk score
                      </p>
                      <p className="mt-1 text-lg font-medium tabular-nums text-[var(--color-rail)]">
                        {selectedEntry.item.riskScore !== null
                          ? `${selectedEntry.item.riskScore} / 100`
                          : "—"}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-medium text-[var(--color-muted)] uppercase">
                        Model confidence
                      </p>
                      <p className="mt-1 text-lg font-medium tabular-nums text-[var(--color-rail)]">
                        {selectedEntry.item.confidence !== null
                          ? `${Math.round(selectedEntry.item.confidence * 100)}%`
                          : "—"}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-medium text-[var(--color-muted)] uppercase">
                        Deterministic flags
                      </p>
                      <p className="mt-1 text-lg font-medium tabular-nums text-[var(--color-rail)]">
                        {selectedEntry.item.deterministicFlags.length}
                      </p>
                    </div>
                  </div>

                  {selectedEntry.item.summary ? (
                    <div>
                      <h3 className="text-xs font-medium tracking-[0.04em] text-[var(--color-muted)] uppercase">
                        CAP-07 screening summary
                      </h3>
                      <p className="mt-1.5 text-sm leading-relaxed text-[var(--color-ink)]">
                        {selectedEntry.item.summary}
                      </p>
                    </div>
                  ) : null}

                  {selectedEntry.item.reasonCategories.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-medium text-[var(--color-muted)]">
                        Reason categories:
                      </span>
                      {selectedEntry.item.reasonCategories.map((cat) => (
                        <span
                          key={cat}
                          className="inline-flex items-center rounded-full border border-[#F3C7C1] bg-[var(--color-fail-surface)] px-2.5 py-0.5 text-xs font-medium text-[var(--color-fail)]"
                        >
                          {formatScreeningReasonCategory(cat)}
                        </span>
                      ))}
                    </div>
                  ) : null}

                  {selectedEntry.item.deterministicFlags.length > 0 ? (
                    <div className="space-y-2">
                      <h3 className="text-xs font-medium tracking-[0.04em] text-[var(--color-muted)] uppercase">
                        Deterministic blocking flags
                      </h3>
                      <ul className="space-y-1.5 text-xs text-[var(--color-ink)]">
                        {selectedEntry.item.deterministicFlags.map((flag, idx) => (
                          <li
                            key={`${flag.code}-${flag.field}-${idx}`}
                            className="rounded-lg border border-[#F3C7C1] bg-[var(--color-fail-surface)] px-3 py-2"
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
                    <h3 className="text-xs font-medium tracking-[0.04em] text-[var(--color-muted)] uppercase">
                      Immutable PRD snapshot (v{selectedEntry.item.prdVersionNumber})
                    </h3>
                    <dl className="divide-y divide-[var(--color-hairline)] text-xs">
                      <div className="flex items-center justify-between py-2">
                        <dt className="text-[var(--color-muted)]">Category</dt>
                        <dd className="font-medium text-[var(--color-ink)]">
                          {selectedEntry.item.prdContent.category || "—"}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between py-2">
                        <dt className="text-[var(--color-muted)]">Budget</dt>
                        <dd className="font-medium tabular-nums text-[var(--color-ink)]">
                          {selectedEntry.item.prdContent.budgetPaisa !== null
                            ? formatPkr(selectedEntry.item.prdContent.budgetPaisa)
                            : "—"}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between py-2">
                        <dt className="text-[var(--color-muted)]">Deadline</dt>
                        <dd className="font-medium text-[var(--color-ink)]">
                          {selectedEntry.item.prdContent.deadline ?? "—"}
                        </dd>
                      </div>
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
                          <p className="font-medium text-[var(--color-rail)]">{label}</p>
                          <p className="mt-0.5 leading-relaxed whitespace-pre-wrap text-[var(--color-slate)]">
                            {text}
                          </p>
                        </div>
                      ))}
                  </div>
                </section>
              )}

              {/* Right pane: Decision panel with mandatory reason */}
              <section
                aria-label="Decision panel"
                className="rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] p-5"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-medium text-[var(--color-rail)]">
                    Decision
                  </h2>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      selectedEntry.kind === "screening"
                        ? "bg-[var(--color-fail-surface)] text-[var(--color-fail)]"
                        : selectedEntry.item.status === "Approved"
                          ? "bg-[var(--color-ok-surface)] text-[var(--color-ok)]"
                          : "bg-[#F0F1F5] text-[#4B5165]"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full bg-current"
                    />
                    {selectedEntry.kind === "screening"
                      ? selectedEntry.item.outcome
                      : selectedEntry.item.status}
                  </span>
                </div>

                {selectedEntry.kind === "evidence" ? (
                  <dl className="mt-4 space-y-2 border-b border-[var(--color-hairline)] pb-4 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-[var(--color-muted)]">File type</dt>
                      <dd className="text-right font-medium text-[var(--color-ink)]">
                        {mimeLabel(selectedEntry.item.fileMime)}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-[var(--color-muted)]">Issuer</dt>
                      <dd className="text-right font-medium text-[var(--color-ink)]">
                        {selectedEntry.item.issuer}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-[var(--color-muted)]">Issue date</dt>
                      <dd className="font-medium text-[var(--color-ink)]">
                        {selectedEntry.item.issueDate}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-[var(--color-muted)]">Expiry</dt>
                      <dd className="font-medium text-[var(--color-ink)]">
                        {selectedEntry.item.expiryDate ?? "No expiry"}
                      </dd>
                    </div>
                    {selectedEntry.item.reference ? (
                      <div className="flex items-center justify-between gap-2">
                        <dt className="text-[var(--color-muted)]">
                          Credential ID
                        </dt>
                        <dd className="font-medium text-[var(--color-ink)]">
                          {selectedEntry.item.reference}
                        </dd>
                      </div>
                    ) : null}
                    {selectedEntry.item.issuerScore ? (
                      <div className="flex items-center justify-between gap-2">
                        <dt className="text-[var(--color-muted)]">Score</dt>
                        <dd className="font-medium text-[var(--color-ink)]">
                          {selectedEntry.item.issuerScore}
                        </dd>
                      </div>
                    ) : null}
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-[var(--color-muted)]">
                        Points impact
                      </dt>
                      <dd className="font-medium text-[var(--color-rail)]">
                        {selectedEntry.item.status === "Pending"
                          ? selectedEntry.item.approvedUnexpiredCount < 4
                            ? `+5 (${selectedEntry.item.approvedUnexpiredCount + 1} of 4 cap)`
                            : "At 4-certificate cap (20 pts)"
                          : `${Math.min(4, selectedEntry.item.approvedUnexpiredCount)} of 4 active`}
                      </dd>
                    </div>
                  </dl>
                ) : selectedEntry.kind === "identity" ? (
                  <dl className="mt-4 space-y-2 border-b border-[var(--color-hairline)] pb-4 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-[var(--color-muted)]">Reference</dt>
                      <dd className="font-medium text-[var(--color-ink)]">
                        {selectedEntry.item.reference}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-[var(--color-muted)]">
                        Credit bonus
                      </dt>
                      <dd className="font-medium text-[var(--color-rail)]">
                        {selectedEntry.item.applicant.freelancerProfileStatus ===
                        "Active"
                          ? "+2 credits on approval"
                          : "Applies once Freelancer activates"}
                      </dd>
                    </div>
                  </dl>
                ) : (
                  <dl className="mt-4 space-y-2 border-b border-[var(--color-hairline)] pb-4 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-[var(--color-muted)]">PRD version</dt>
                      <dd className="font-medium text-[var(--color-ink)]">
                        v{selectedEntry.item.prdVersionNumber}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-[var(--color-muted)]">Risk score</dt>
                      <dd className="font-medium tabular-nums text-[var(--color-ink)]">
                        {selectedEntry.item.riskScore !== null
                          ? `${selectedEntry.item.riskScore} / 100`
                          : "—"}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-[var(--color-muted)]">
                        Published version
                      </dt>
                      <dd className="font-medium text-[var(--color-rail)]">
                        {selectedEntry.item.currentPublishedVersionNumber !== null
                          ? `v${selectedEntry.item.currentPublishedVersionNumber}`
                          : "None yet"}
                      </dd>
                    </div>
                  </dl>
                )}

                <div className="mt-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="admin-decision-reason"
                      className="text-xs font-medium text-[var(--color-muted)]"
                    >
                      Reason (required)
                    </label>
                    <span
                      className={`text-[11px] ${
                        hasValidReason
                          ? "text-[var(--color-ok)]"
                          : "text-[var(--color-muted)]"
                      }`}
                    >
                      {normalizedReason.length}/{DECISION_REASON_MIN_LENGTH}+
                    </span>
                  </div>
                  <textarea
                    id="admin-decision-reason"
                    rows={4}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder={
                      selectedEntry.kind === "evidence"
                        ? "Explain why this credential is approved, rejected, or revoked..."
                        : selectedEntry.kind === "identity"
                          ? "Confirm synthetic MOCK-* compliance or explain rejection..."
                          : "Explain why this held PRD version is cleared for publication or kept held..."
                    }
                    className="w-full rounded-lg border border-[#D7D9E3] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-accent)] focus:outline-none"
                  />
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
                        className="flex-1 rounded-lg bg-[var(--color-accent)] px-3.5 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {submitting ? "Saving…" : "Clear & Publish"}
                      </button>
                      <button
                        type="button"
                        disabled={submitting || !hasValidReason}
                        onClick={() => void handleScreeningDecision("KeepHeld")}
                        className="flex-1 rounded-lg border border-[#D7D9E3] bg-white px-3.5 py-2 text-sm font-medium text-[var(--color-fail)] transition-colors hover:border-[#f0c6cc] hover:bg-[var(--color-fail-surface)] disabled:cursor-not-allowed disabled:opacity-50"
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
                        className="flex-1 rounded-lg bg-[var(--color-accent)] px-3.5 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {submitting ? "Saving…" : "Approve"}
                      </button>
                      <button
                        type="button"
                        disabled={submitting || !hasValidReason}
                        onClick={() => void handleIdentityDecision("Rejected")}
                        className="flex-1 rounded-lg border border-[#D7D9E3] bg-white px-3.5 py-2 text-sm font-medium text-[var(--color-fail)] transition-colors hover:border-[#f0c6cc] hover:bg-[var(--color-fail-surface)] disabled:cursor-not-allowed disabled:opacity-50"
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
                        className="flex-1 rounded-lg bg-[var(--color-accent)] px-3.5 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {submitting ? "Saving…" : "Approve"}
                      </button>
                      <button
                        type="button"
                        disabled={submitting || !hasValidReason}
                        onClick={() => void handleEvidenceDecision("Rejected")}
                        className="flex-1 rounded-lg border border-[#D7D9E3] bg-white px-3.5 py-2 text-sm font-medium text-[var(--color-fail)] transition-colors hover:border-[#f0c6cc] hover:bg-[var(--color-fail-surface)] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        Reject
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      disabled={submitting || !hasValidReason}
                      onClick={() => void handleEvidenceDecision("Revoked")}
                      className="w-full rounded-lg border border-[#f0c6cc] bg-[var(--color-fail-surface)] px-3.5 py-2 text-sm font-medium text-[var(--color-fail)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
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
