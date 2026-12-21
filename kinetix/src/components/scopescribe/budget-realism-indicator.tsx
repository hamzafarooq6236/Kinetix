"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, ChevronRight, RefreshCw, Scale, X } from "lucide-react";
import { useAiJobStream } from "@/components/ai/use-ai-job-stream";
import type { BudgetRealismDto, RequestBudgetRealismResult } from "@/server/budget-realism-service";
import { formatPkr } from "@/server/rules/scoping";
import { PRIMARY_BUTTON_CLASS, SECONDARY_BUTTON_CLASS } from "./field-styles";

export const PRD_DRAFT_SAVED_EVENT = "kinetix:prd-draft-saved";

interface BudgetRealismIndicatorProps {
  projectId: string;
  initialAssessment: BudgetRealismDto;
  canEdit: boolean;
}

type ChipTone = "ok" | "warn" | "fail" | "accent" | "neutral";

const CHIP_TONE_CLASS: Record<ChipTone, string> = {
  ok: "bg-[var(--color-ok-surface)] text-[var(--color-ok)] border-[#BFE3D2]",
  warn: "bg-[var(--color-warn-surface)] text-[var(--color-warn)] border-[#F0D9A6]",
  fail: "bg-[var(--color-fail-surface)] text-[var(--color-fail)] border-[#F3C7C1]",
  accent: "bg-[var(--color-accent-soft)] text-[var(--color-accent-ink)] border-[#D9D4FA]",
  neutral: "bg-[#F0F1F5] text-[var(--color-slate)] border-[var(--color-hairline)]",
};

const STEP_LABELS: Record<string, string> = {
  "validating-input": "Validating PRD budget & category",
  "calling-model": "Selecting comparable PKR market rates",
  "validating-output": "Verifying IDs & computing FR-078 bands",
};

function toneForAssessment(assessment: BudgetRealismDto): ChipTone {
  if (assessment.status === "Pending") return "accent";
  if (assessment.status === "Failed") return "warn";
  if (assessment.status === "NotChecked") return "neutral";
  switch (assessment.rating) {
    case "Realistic":
      return "ok";
    case "Low":
      return "warn";
    case "SignificantlyBelowMarket":
      return "fail";
    case "InsufficientSampleData":
    default:
      return "neutral";
  }
}

function formatRatioShort(ratio: number | null): string | null {
  if (ratio === null || !Number.isFinite(ratio)) return null;
  return `${ratio.toFixed(2)}× median`;
}

function formatCaptureDateLine(assessment: BudgetRealismDto): string {
  if (assessment.sampleCount === 0 || !assessment.capturedOn) {
    return "No reference dates";
  }
  if (
    assessment.capturedRangeStart &&
    assessment.capturedRangeEnd &&
    assessment.capturedRangeStart !== assessment.capturedRangeEnd
  ) {
    return `${assessment.capturedRangeStart} to ${assessment.capturedRangeEnd}`;
  }
  return `Captured ${assessment.capturedOn}`;
}

function badgeLabel(assessment: BudgetRealismDto): string {
  if (assessment.status === "Pending") return "CAP-02 Checking budget…";
  if (assessment.status === "Failed") return "CAP-02 Check pending";
  if (assessment.status === "NotChecked") return "CAP-02 Check budget";
  const ratioText = formatRatioShort(assessment.ratio);
  const core = ratioText
    ? `CAP-02 ${assessment.label} · ${ratioText}`
    : `CAP-02 ${assessment.label}`;
  return assessment.stale ? `${core} · Outdated` : core;
}

export function BudgetRealismIndicator({
  projectId,
  initialAssessment,
  canEdit,
}: BudgetRealismIndicatorProps) {
  const [assessment, setAssessment] = useState<BudgetRealismDto>(initialAssessment);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [activeJobId, setActiveJobId] = useState<string | null>(
    initialAssessment.status === "Pending" ? initialAssessment.aiJobId : null,
  );
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  const stream = useAiJobStream(activeJobId);

  const refreshAssessment = useCallback(async () => {
    try {
      const response = await fetch(
        `/api/projects/${encodeURIComponent(projectId)}/budget-realism`,
        { cache: "no-store" },
      );
      if (!response.ok) return;
      const next = (await response.json()) as BudgetRealismDto;
      setAssessment(next);
      if (next.status === "Pending" && next.aiJobId) {
        setActiveJobId(next.aiJobId);
      } else {
        setActiveJobId(null);
      }
      window.dispatchEvent(
        new CustomEvent("kinetix:prd-publication-refresh", { detail: { projectId } }),
      );
    } catch {
      // Ignore transient refresh failures; user can manually retry.
    }
  }, [projectId]);

  // Refresh when the CAP-02 SSE stream reaches a terminal phase.
  useEffect(() => {
    if (!activeJobId) return;
    if (
      stream.phase !== "completed" &&
      stream.phase !== "failed" &&
      stream.phase !== "budget_exhausted"
    ) {
      return;
    }
    const controller = new AbortController();
    fetch(`/api/projects/${encodeURIComponent(projectId)}/budget-realism`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then((response) => (response.ok ? (response.json() as Promise<BudgetRealismDto>) : null))
      .then((next) => {
        if (!next || controller.signal.aborted) return;
        setAssessment(next);
        setActiveJobId(next.status === "Pending" && next.aiJobId ? next.aiJobId : null);
        window.dispatchEvent(
          new CustomEvent("kinetix:prd-publication-refresh", { detail: { projectId } }),
        );
      })
      .catch(() => {
        // Ignore aborted or transient refresh errors.
      });
    return () => controller.abort();
  }, [activeJobId, projectId, stream.phase]);

  // Fallback reconciliation poll while Pending in case SSE is interrupted.
  useEffect(() => {
    if (assessment.status !== "Pending") return;
    const timer = setInterval(() => {
      void refreshAssessment();
    }, 4000);
    return () => clearInterval(timer);
  }, [assessment.status, refreshAssessment]);

  // Refresh staleness & prerequisites whenever ScopeScribe saves a draft.
  useEffect(() => {
    const onDraftSaved = (event: Event) => {
      const detail = (event as CustomEvent<{ projectId?: string }>).detail;
      if (!detail || detail.projectId === projectId) {
        void refreshAssessment();
      }
    };
    window.addEventListener(PRD_DRAFT_SAVED_EVENT, onDraftSaved);
    return () => window.removeEventListener(PRD_DRAFT_SAVED_EVENT, onDraftSaved);
  }, [projectId, refreshAssessment]);

  // Escape key closes the drawer and restores focus to the indicator trigger.
  useEffect(() => {
    if (!drawerOpen) return;
    closeButtonRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setDrawerOpen(false);
        triggerRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [drawerOpen]);

  const triggerCheck = async () => {
    if (!canEdit || submitting || !assessment.canCheck) return;
    setSubmitting(true);
    setActionError(null);
    try {
      const response = await fetch(
        `/api/projects/${encodeURIComponent(projectId)}/budget-realism`,
        { method: "POST" },
      );
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        setActionError(
          body?.error?.message ?? "Could not start the CAP-02 budget realism check.",
        );
        return;
      }
      const result = body as RequestBudgetRealismResult;
      setAssessment(result.assessment);
      setActiveJobId(result.status === "Pending" ? result.aiJobId : null);
      if (result.status !== "Pending") {
        window.dispatchEvent(
          new CustomEvent("kinetix:prd-publication-refresh", { detail: { projectId } }),
        );
      }
    } catch {
      setActionError("Network error starting the budget realism check. Try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const closeDrawer = () => {
    setDrawerOpen(false);
    triggerRef.current?.focus();
  };

  const tone = toneForAssessment(assessment);
  const canRunCheck = canEdit && assessment.canCheck && !submitting && assessment.status !== "Pending";

  return (
    <div className="inline-flex flex-wrap items-center gap-1.5">
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={drawerOpen}
        aria-controls="cap02-budget-drawer"
        onClick={() => setDrawerOpen(true)}
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium tabular-nums transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)] ${CHIP_TONE_CLASS[tone]}`}
      >
        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" aria-hidden="true" />
        <span>{badgeLabel(assessment)}</span>
        <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-75" aria-hidden="true" />
      </button>

      {assessment.status === "Failed" && canEdit ? (
        <button
          type="button"
          onClick={() => void triggerCheck()}
          disabled={!canRunCheck}
          className="inline-flex items-center gap-1 rounded-full border border-[#8B8EA5] bg-white px-2.5 py-1 text-xs font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-canvas)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)] disabled:cursor-not-allowed disabled:opacity-55"
        >
          <RefreshCw className="h-3 w-3" aria-hidden="true" />
          Retry
        </button>
      ) : null}

      {drawerOpen ? (
        <div className="fixed inset-0 z-50 flex justify-end bg-[#1B1547]/25 backdrop-blur-[1px]">
          <div
            aria-hidden="true"
            className="flex-1"
            onClick={closeDrawer}
          />
          <aside
            id="cap02-budget-drawer"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cap02-drawer-title"
            className="flex h-full w-full max-w-lg flex-col border-l border-[var(--color-hairline)] bg-[var(--color-surface)] shadow-xl"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b border-[var(--color-hairline)] px-5 py-4">
              <div className="min-w-0">
                <p className="text-[11px] font-medium tracking-wide text-[var(--color-muted)] uppercase">
                  CAP-02 · Budget realism
                  {assessment.configVersion !== null ? ` · Config v${assessment.configVersion}` : ""}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <h2
                    id="cap02-drawer-title"
                    className="text-lg font-medium text-[var(--color-rail)]"
                  >
                    {assessment.label}
                  </h2>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium ${CHIP_TONE_CLASS[tone]}`}
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
                    {assessment.status === "Completed" && assessment.ratio !== null
                      ? `${Math.round(assessment.ratio * 100)}% of median`
                      : assessment.status === "Failed"
                        ? "Check pending"
                        : assessment.status === "Pending"
                          ? "In progress"
                          : assessment.label}
                  </span>
                </div>
              </div>
              <button
                ref={closeButtonRef}
                type="button"
                aria-label="Close budget realism panel"
                onClick={closeDrawer}
                className="rounded-lg p-1.5 text-[var(--color-muted)] hover:bg-[var(--color-canvas)] hover:text-[var(--color-ink)] focus-visible:outline-2 focus-visible:outline-[var(--color-accent)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
              {/* Advisory banner */}
              <div className="flex items-start gap-2.5 rounded-lg border border-[var(--color-hairline)] bg-[var(--color-canvas)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--color-slate)]">
                <Scale className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-accent)]" aria-hidden="true" />
                <p>{assessment.advisoryLabel}</p>
              </div>

              {/* Action bar */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void triggerCheck()}
                    disabled={!canRunCheck}
                    className={
                      assessment.status === "NotChecked" ||
                      assessment.status === "Failed" ||
                      assessment.stale
                        ? PRIMARY_BUTTON_CLASS
                        : SECONDARY_BUTTON_CLASS
                    }
                  >
                    <RefreshCw
                      className={`h-4 w-4 ${assessment.status === "Pending" || submitting ? "animate-spin" : ""}`}
                      aria-hidden="true"
                    />
                    {assessment.status === "Pending" || submitting
                      ? "Checking budget…"
                      : assessment.status === "Failed"
                        ? "Retry check"
                        : assessment.status === "NotChecked"
                          ? "Run CAP-02 check"
                          : "Re-check budget"}
                  </button>
                  {assessment.category ? (
                    <span className="text-xs text-[var(--color-muted)]">
                      Category: <strong className="font-medium text-[var(--color-ink)]">{assessment.category}</strong>
                    </span>
                  ) : null}
                </div>

                {!assessment.canCheck && assessment.cannotCheckReason ? (
                  <p className="text-xs text-[var(--color-muted)]">
                    {assessment.cannotCheckReason} Save your draft after updating the canvas.
                  </p>
                ) : null}

                {actionError ? (
                  <p role="alert" className="text-xs text-[var(--color-fail)]">
                    {actionError}
                  </p>
                ) : null}
              </div>

              {/* Stale warning */}
              {assessment.stale && assessment.status === "Completed" ? (
                <div
                  role="status"
                  className="flex items-start gap-2.5 rounded-lg border border-[#F0D9A6] bg-[var(--color-warn-surface)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--color-warn)]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <p>
                    The draft budget, category, scope, or market rates changed after this check ran.
                    Re-check to refresh against the current draft.
                  </p>
                </div>
              ) : null}

              {/* Pending SSE progress */}
              {assessment.status === "Pending" ? (
                <div
                  role="status"
                  aria-live="polite"
                  className="space-y-2 rounded-lg border border-[#D9D4FA] bg-[var(--color-accent-soft)] px-3.5 py-3 text-xs text-[var(--color-accent-ink)]"
                >
                  <p className="font-medium">
                    Running CAP-02 via BullMQ ({stream.status ?? "Queued"})
                  </p>
                  {stream.steps.length > 0 ? (
                    <ul className="space-y-1 text-[var(--color-ink)]">
                      {stream.steps.map((step, index) => (
                        <li key={`${step}-${index}`} className="flex items-center gap-1.5">
                          <CheckCircle2 className="h-3.5 w-3.5 text-[var(--color-accent)]" aria-hidden="true" />
                          <span>{STEP_LABELS[step] ?? step}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-[var(--color-slate)]">
                      Comparing your adopted draft against seeded PKR category market rates…
                    </p>
                  )}
                </div>
              ) : null}

              {/* Failed / unavailable honest state */}
              {assessment.status === "Failed" ? (
                <div
                  role="status"
                  className="space-y-2 rounded-lg border border-[#F0D9A6] bg-[var(--color-warn-surface)] px-3.5 py-3 text-xs leading-relaxed text-[var(--color-warn)]"
                >
                  <p className="font-medium">Check pending — AI assessment unavailable</p>
                  <p>
                    {assessment.errorMessage ??
                      "The budget realism check could not complete right now."}
                  </p>
                  <p className="text-[var(--color-slate)]">
                    Your draft is saved. No rating or median was fabricated — use Retry once AI is
                    available.
                  </p>
                </div>
              ) : null}

              {/* Completed summary + comparables */}
              {assessment.status === "Completed" ? (
                <>
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-y border-[var(--color-hairline)] py-3.5 text-sm tabular-nums">
                    <div>
                      <dt className="text-xs text-[var(--color-muted)]">Your draft budget</dt>
                      <dd className="mt-0.5 font-medium text-[var(--color-ink)]">
                        {assessment.budgetPaisa !== null ? formatPkr(assessment.budgetPaisa) : "—"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-[var(--color-muted)]">Comparable median</dt>
                      <dd className="mt-0.5 font-medium text-[var(--color-ink)]">
                        {assessment.medianPaisa !== null ? formatPkr(assessment.medianPaisa) : "—"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-[var(--color-muted)]">Budget / median ratio</dt>
                      <dd className="mt-0.5 font-medium text-[var(--color-ink)]">
                        {assessment.ratio !== null
                          ? `${Math.round(assessment.ratio * 100)}% (${assessment.ratio.toFixed(2)}×)`
                          : "—"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-[var(--color-muted)]">Sample & date</dt>
                      <dd className="mt-0.5 font-medium text-[var(--color-ink)]">
                        {assessment.sampleCount}{" "}
                        {assessment.sampleCount === 1 ? "comparable" : "comparables"}
                        <span className="block text-xs font-normal text-[var(--color-muted)]">
                          {formatCaptureDateLine(assessment)}
                        </span>
                      </dd>
                    </div>
                  </dl>

                  {assessment.needsHumanReview ? (
                    <div
                      role="status"
                      className="rounded-lg border border-[#F0D9A6] bg-[var(--color-warn-surface)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--color-warn)]"
                    >
                      Model confidence was{" "}
                      {assessment.confidence !== null
                        ? `${Math.round(assessment.confidence * 100)}%`
                        : "below threshold"}
                      . Inspect the cited comparables directly before relying on this advisory note.
                    </div>
                  ) : null}

                  {assessment.advice ? (
                    <section aria-labelledby="cap02-advice-heading" className="space-y-1">
                      <h3
                        id="cap02-advice-heading"
                        className="text-xs font-medium tracking-wide text-[var(--color-muted)] uppercase"
                      >
                        Scope & phasing advice
                      </h3>
                      <p className="text-sm leading-relaxed text-[var(--color-ink)]">
                        {assessment.advice}
                      </p>
                    </section>
                  ) : null}

                  <section aria-labelledby="cap02-comparables-heading" className="space-y-2.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <h3
                        id="cap02-comparables-heading"
                        className="text-xs font-medium tracking-wide text-[var(--color-muted)] uppercase"
                      >
                        Verified PKR comparables ({assessment.sampleCount})
                      </h3>
                      {assessment.capturedOn ? (
                        <span className="text-xs text-[var(--color-muted)]">
                          As of {assessment.capturedOn}
                        </span>
                      ) : null}
                    </div>

                    {assessment.comparables.length === 0 ? (
                      <p className="rounded-lg border border-[var(--color-hairline)] bg-[var(--color-canvas)] px-3.5 py-3 text-xs leading-relaxed text-[var(--color-slate)]">
                        No verified market-rate records in {assessment.category || "this category"}{" "}
                        matched this project scope. Result is reported as{" "}
                        <strong className="font-medium text-[var(--color-ink)]">
                          Insufficient sample data
                        </strong>{" "}
                        rather than fabricating a rating.
                      </p>
                    ) : (
                      <ul className="divide-y divide-[var(--color-hairline)] border-y border-[var(--color-hairline)]">
                        {assessment.comparables.map((item) => (
                          <li key={item.id} className="space-y-1 py-3">
                            <div className="flex items-baseline justify-between gap-3">
                              <div className="min-w-0">
                                <span className="mr-1.5 inline-block rounded bg-[var(--color-canvas)] px-1.5 py-0.5 font-mono text-[11px] font-medium text-[var(--color-slate)]">
                                  {item.id}
                                </span>
                                <span className="text-sm font-medium text-[var(--color-ink)]">
                                  {item.title}
                                </span>
                              </div>
                              <span className="shrink-0 text-sm font-medium tabular-nums text-[var(--color-rail)]">
                                {formatPkr(item.amountPaisa)}
                              </span>
                            </div>
                            <p className="text-xs text-[var(--color-muted)]">
                              Captured {item.capturedOn}
                              {item.durationWeeks !== null ? ` · ${item.durationWeeks} weeks` : ""}
                              {` · ${item.source}`}
                            </p>
                            <p className="text-xs leading-relaxed text-[var(--color-slate)]">
                              {item.scopeSummary}
                            </p>
                            <p className="text-xs leading-relaxed text-[var(--color-ink)]">
                              <span className="font-medium text-[var(--color-accent-ink)]">
                                Why comparable:
                              </span>{" "}
                              {item.reason}
                            </p>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                </>
              ) : null}
            </div>

            {/* Footer FR-078 band legend */}
            <div className="border-t border-[var(--color-hairline)] bg-[var(--color-canvas)] px-5 py-3 text-[11.5px] leading-relaxed text-[var(--color-muted)]">
              FR-078 bands: &lt;50% Significantly Below Market · 50%–&lt;80% Low · ≥80% Realistic ·
              0 verified samples = Insufficient sample data.
            </div>
          </aside>
        </div>
      ) : null}
    </div>
  );
}
