"use client";

import { useEffect, useRef } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Clock,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { useAiJobStream } from "@/components/ai/use-ai-job-stream";
import type { GateSpineChip, GateSpineStep } from "@/components/workspace/gate-spine-shell";
import type { PrdReadinessDto } from "@/server/clarity-service";
import {
  READINESS_CORE_COUNT,
  READINESS_GATE_MIN_CLEAR,
  READINESS_ITEMS,
  READINESS_ITEM_COUNT,
  type ReadinessItemId,
  type ReadinessItemResult,
  getReadinessItemDefinition,
} from "@/server/rules/readiness";
import type { PrdTextSectionKey } from "@/server/rules/scoping";
import { SECONDARY_BUTTON_CLASS } from "./field-styles";

const STEP_LABELS: Record<string, string> = {
  "validating-input": "Validating draft…",
  "calling-model": "Evaluating 20 items…",
  "validating-output": "Verifying quotes…",
};

export function ClarityJobStreamBridge({
  jobId,
  onStep,
  onTerminal,
}: {
  jobId: string;
  onStep: (label: string | null) => void;
  onTerminal: () => void;
}) {
  const stream = useAiJobStream(jobId);
  const finishedRef = useRef(false);

  useEffect(() => {
    const lastStep = stream.steps.at(-1);
    onStep(lastStep ? (STEP_LABELS[lastStep] ?? lastStep) : null);
  }, [onStep, stream.steps]);

  useEffect(() => {
    if (finishedRef.current) return;
    if (
      stream.phase === "completed" ||
      stream.phase === "failed" ||
      stream.phase === "budget_exhausted" ||
      stream.phase === "session_ended"
    ) {
      finishedRef.current = true;
      onTerminal();
    }
  }, [onTerminal, stream.phase]);

  return null;
}

export interface ReadinessSpineModel {
  spineTitle: string;
  spineEyebrow: string;
  spineChip: GateSpineChip;
  steps: GateSpineStep[];
  progressPercent: number;
  firstOpenIndex: number;
}

function itemStatusDetail(item: ReadinessItemResult, freshCompleted: boolean): string | undefined {
  if (!freshCompleted) {
    return item.status === "missing" ? "Empty" : "Check pending";
  }
  if (item.status === "clear") return undefined;
  if (item.status === "ambiguous") return "Ambiguous";
  return item.rejectedQuote ? "Quote unverified" : "Missing";
}

/** Builds the 20-item Gate Spine steps (14 core first, then 6 marked optional). */
export function buildReadinessSpineModel(
  readiness: PrdReadinessDto,
  options: { dirty: boolean; latestVersionNumber: number | null; checking: boolean },
): ReadinessSpineModel {
  const { dirty, latestVersionNumber, checking } = options;
  const isChecking = checking || readiness.status === "Pending";
  const freshCompleted = readiness.status === "Completed" && !readiness.stale && !dirty;
  const clearCount = freshCompleted ? readiness.clearCount : 0;
  const coreClearCount = freshCompleted ? readiness.coreClearCount : 0;

  const byKey = new Map<ReadinessItemId, ReadinessItemResult>(
    readiness.items.map((item) => [item.itemKey, item]),
  );

  const steps: GateSpineStep[] = READINESS_ITEMS.map((def) => {
    const entry = byKey.get(def.itemKey);
    const verifiedStatus = freshCompleted ? (entry?.status ?? "missing") : "pending";
    const status: GateSpineStep["status"] =
      verifiedStatus === "clear"
        ? "done"
        : verifiedStatus === "ambiguous"
          ? "warn"
          : "open";
    return {
      id: def.itemKey,
      label: def.label,
      badge: def.core ? undefined : "Optional",
      detail: entry ? itemStatusDetail(entry, freshCompleted) : "Check pending",
      done: status === "done",
      status,
    };
  });

  const firstOpenIndex = steps.findIndex((step) => step.status !== "done");
  const versionPrefix = latestVersionNumber ? `PRD v${latestVersionNumber}` : "PRD draft";

  let spineChip: GateSpineChip;
  if (isChecking) {
    spineChip = { label: "Checking…", tone: "accent" };
  } else if (readiness.status === "Failed" || !freshCompleted) {
    spineChip = { label: "Check pending", tone: "warn" };
  } else if (readiness.gatePassed) {
    spineChip = { label: "Gate met", tone: "ok" };
  } else if (readiness.failingCoreItems.length > 0) {
    spineChip = {
      label: `${readiness.failingCoreItems.length} core open`,
      tone: "warn",
    };
  } else {
    spineChip = {
      label: `${READINESS_GATE_MIN_CLEAR - clearCount} more clear needed`,
      tone: "neutral",
    };
  }

  return {
    spineTitle: `Readiness ${clearCount}/${READINESS_ITEM_COUNT}`,
    spineEyebrow: `${versionPrefix} · ${coreClearCount}/${READINESS_CORE_COUNT} core clear`,
    spineChip,
    steps,
    progressPercent: (clearCount / READINESS_ITEM_COUNT) * 100,
    firstOpenIndex: firstOpenIndex === -1 ? steps.length - 1 : firstOpenIndex,
  };
}

/** Compact CAP-01 indicators rendered inside `<ScopeScribeStudio>`'s `indicators` slot. */
export function ClarityIndicators({
  readiness,
  dirty,
  checking,
  stepLabel,
  canCheck,
  onRunCheck,
}: {
  readiness: PrdReadinessDto;
  dirty: boolean;
  checking: boolean;
  stepLabel: string | null;
  canCheck: boolean;
  onRunCheck: () => void;
}) {
  const isChecking = checking || readiness.status === "Pending";
  const freshCompleted = readiness.status === "Completed" && !readiness.stale && !dirty;

  if (isChecking) {
    return (
      <span
        role="status"
        aria-live="polite"
        className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-accent-soft)] px-2.5 py-1 text-xs font-medium text-[var(--color-accent-ink)]"
      >
        <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        CAP-01 {stepLabel ?? "Checking…"}
      </span>
    );
  }

  if (freshCompleted && readiness.clarityScore !== null) {
    return (
      <>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium tabular-nums ${
            readiness.gatePassed
              ? "bg-[var(--color-ok-surface)] text-[var(--color-ok)]"
              : "bg-[var(--color-accent-soft)] text-[var(--color-accent-ink)]"
          }`}
        >
          <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          CAP-01 Clarity {readiness.clarityScore}/100
        </span>
        {readiness.creepRiskScore !== null ? (
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium tabular-nums ${
              readiness.creepRiskScore > 0
                ? "bg-[var(--color-warn-surface)] text-[var(--color-warn)]"
                : "bg-[#F0F1F5] text-[var(--color-slate)]"
            }`}
          >
            Creep risk {readiness.creepRiskScore}/10
          </span>
        ) : null}
        <button
          type="button"
          onClick={onRunCheck}
          disabled={!canCheck}
          className="inline-flex items-center gap-1 rounded-lg border border-[var(--color-line-strong)] bg-white px-2.5 py-1 text-xs font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-canvas)] disabled:cursor-not-allowed disabled:opacity-55"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Re-check
        </button>
      </>
    );
  }

  const isFailed = readiness.status === "Failed";
  const actionLabel = isFailed ? "Retry" : readiness.stale || dirty ? "Re-check" : "Check clarity";

  return (
    <>
      <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-warn-surface)] px-2.5 py-1 text-xs font-medium text-[var(--color-warn)]">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        CAP-01 Check pending
      </span>
      <button
        type="button"
        onClick={onRunCheck}
        disabled={!canCheck}
        className="inline-flex items-center gap-1 rounded-lg border border-[var(--color-accent)] bg-white px-2.5 py-1 text-xs font-medium text-[var(--color-accent-ink)] transition-colors hover:bg-[var(--color-accent-soft)] disabled:cursor-not-allowed disabled:opacity-55"
      >
        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
        {actionLabel}
      </button>
    </>
  );
}

/** Expandable CAP-01 readiness summary, ambiguity flags with rewrites, and 20-item breakdown. */
export function ClarityAssessmentPanel({
  readiness,
  dirty,
  checking,
  stepLabel,
  requestError,
  canEdit,
  onRunCheck,
  onJumpToItem,
  onCopyRewrite,
}: {
  readiness: PrdReadinessDto;
  dirty: boolean;
  checking: boolean;
  stepLabel: string | null;
  requestError: string | null;
  canEdit: boolean;
  onRunCheck: () => void;
  onJumpToItem: (itemKey: ReadinessItemId) => void;
  onCopyRewrite: (field: PrdTextSectionKey, rewrite: string) => void;
}) {
  const isChecking = checking || readiness.status === "Pending";
  const freshCompleted = readiness.status === "Completed" && !readiness.stale && !dirty;
  const isFailed = readiness.status === "Failed";
  const needsCheck = !isChecking && !freshCompleted;

  return (
    <section
      aria-label="CAP-01 scope clarity and readiness"
      className="rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[15px] font-medium text-[var(--color-rail)]">
              CAP-01 Scope clarity
            </h2>
            {freshCompleted && readiness.gatePassed ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-ok-surface)] px-2.5 py-0.5 text-xs font-medium text-[var(--color-ok)]">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Gate met
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-warn-surface)] px-2.5 py-0.5 text-xs font-medium text-[var(--color-warn)]">
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                {isChecking ? "Check running" : "Publication blocked"}
              </span>
            )}
            {readiness.configVersion !== null ? (
              <span className="text-xs text-[var(--color-muted)]">
                Config v{readiness.configVersion}
                {readiness.model ? ` · ${readiness.model}` : ""}
              </span>
            ) : null}
          </div>

          <p className="text-xs leading-relaxed text-[var(--color-slate)]">
            {isChecking
              ? `${stepLabel ?? "Running CAP-01 readiness check…"} Every verdict is verified against verbatim quotes in your adopted draft.`
              : isFailed
                ? `Check pending — ${readiness.errorMessage ?? "CAP-01 could not complete."} Publication stays blocked until clarity is verified.`
                : dirty
                  ? "You have unsaved edits. Save and run CAP-01 to verify clarity on your updated draft."
                  : readiness.stale
                    ? "Your adopted draft changed since the last CAP-01 assessment. Re-run CAP-01 before publishing."
                    : readiness.gateMessage}
          </p>

          {requestError ? (
            <p role="alert" className="text-xs font-medium text-[var(--color-fail)]">
              {requestError}
            </p>
          ) : null}
        </div>

        <button
          type="button"
          onClick={onRunCheck}
          disabled={isChecking || (!canEdit && dirty)}
          className={SECONDARY_BUTTON_CLASS}
        >
          <RefreshCw className={`h-4 w-4 ${isChecking ? "animate-spin" : ""}`} aria-hidden="true" />
          {isChecking
            ? "Checking…"
            : isFailed
              ? "Retry"
              : needsCheck
                ? dirty
                  ? "Save & check clarity"
                  : "Check clarity"
                : "Re-check clarity"}
        </button>
      </div>

      {freshCompleted ? (
        <div className="mt-4 space-y-3 border-t border-[var(--color-hairline)] pt-3.5">
          <dl className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
            <div>
              <dt className="text-[var(--color-muted)]">Clarity score</dt>
              <dd className="mt-0.5 text-sm font-medium text-[var(--color-ink)] tabular-nums">
                {readiness.clarityScore}/100
              </dd>
            </div>
            <div>
              <dt className="text-[var(--color-muted)]">Clear items</dt>
              <dd className="mt-0.5 text-sm font-medium text-[var(--color-ink)] tabular-nums">
                {readiness.clearCount}/{READINESS_ITEM_COUNT}{" "}
                <span className="text-xs font-normal text-[var(--color-muted)]">
                  (min {READINESS_GATE_MIN_CLEAR})
                </span>
              </dd>
            </div>
            <div>
              <dt className="text-[var(--color-muted)]">Core items clear</dt>
              <dd className="mt-0.5 text-sm font-medium text-[var(--color-ink)] tabular-nums">
                {readiness.coreClearCount}/{READINESS_CORE_COUNT}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--color-muted)]">Scope creep risk</dt>
              <dd className="mt-0.5 text-sm font-medium text-[var(--color-ink)] tabular-nums">
                {readiness.creepRiskScore ?? 0}/10
              </dd>
            </div>
          </dl>

          {readiness.failingCoreItems.length > 0 ? (
            <div className="rounded-lg bg-[var(--color-warn-surface)] px-3 py-2 text-xs text-[var(--color-warn)]">
              <span className="font-medium">Core items blocking publication: </span>
              {readiness.failingCoreItems.map((entry, idx) => (
                <span key={entry.itemKey}>
                  {idx > 0 ? ", " : ""}
                  <button
                    type="button"
                    onClick={() => onJumpToItem(entry.itemKey)}
                    className="underline decoration-current/50 hover:decoration-current"
                  >
                    {entry.label} ({entry.status})
                  </button>
                </span>
              ))}
            </div>
          ) : null}

          {readiness.creepFlags.length > 0 ? (
            <details
              open={!readiness.gatePassed}
              className="group border-t border-[var(--color-hairline)] pt-3"
            >
              <summary className="flex cursor-pointer list-none items-center gap-1.5 text-xs font-medium text-[var(--color-ink)] [&::-webkit-details-marker]:hidden">
                <ChevronRight
                  className="h-4 w-4 shrink-0 text-[var(--color-muted)] transition-transform group-open:rotate-90"
                  aria-hidden="true"
                />
                <span>
                  Ambiguity &amp; scope-creep flags ({readiness.creepFlags.length})
                </span>
              </summary>
              <ul className="mt-3 space-y-2.5">
                {readiness.creepFlags.map((flag) => {
                  const def = getReadinessItemDefinition(flag.itemKey);
                  return (
                    <li
                      key={flag.itemKey}
                      className="rounded-lg border border-[var(--color-hairline)] bg-[var(--color-canvas)] p-3 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onJumpToItem(flag.itemKey)}
                          className="font-medium text-[var(--color-ink)] hover:text-[var(--color-accent-ink)] hover:underline"
                        >
                          {flag.label}
                        </button>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            flag.severity === "ambiguous"
                              ? "bg-[var(--color-warn-surface)] text-[var(--color-warn)]"
                              : "bg-[var(--color-fail-surface)] text-[var(--color-fail)]"
                          }`}
                        >
                          {flag.severity === "ambiguous" ? "Ambiguous" : "Missing boundary"}
                        </span>
                      </div>
                      <p className="mt-1 leading-relaxed text-[var(--color-slate)]">{flag.reason}</p>
                      {flag.quote ? (
                        <p className="mt-1.5 border-l-2 border-[var(--color-line-strong)] pl-2 text-[11.5px] text-[var(--color-muted)]">
                          Quoted: “{flag.quote}”
                        </p>
                      ) : null}
                      <div className="mt-2 rounded-md bg-white px-2.5 py-2 text-[11.5px] text-[var(--color-ink)]">
                        <span className="font-medium text-[var(--color-accent-ink)]">
                          Suggested rewrite:{" "}
                        </span>
                        {flag.suggestedRewrite}
                      </div>
                      {canEdit && def.textFieldKey ? (
                        <div className="mt-2 flex items-center justify-between gap-2">
                          <span className="text-[11px] text-[var(--color-muted)]">
                            Copying places text into your canvas; save the draft to adopt it.
                          </span>
                          <button
                            type="button"
                            onClick={() => onCopyRewrite(def.textFieldKey!, flag.suggestedRewrite)}
                            className="shrink-0 rounded-md border border-[var(--color-line-strong)] bg-white px-2 py-1 text-[11px] font-medium text-[var(--color-ink)] hover:bg-[var(--color-accent-soft)]"
                          >
                            Copy to draft
                          </button>
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </details>
          ) : null}

          <details className="group border-t border-[var(--color-hairline)] pt-3">
            <summary className="flex cursor-pointer list-none items-center gap-1.5 text-xs font-medium text-[var(--color-ink)] [&::-webkit-details-marker]:hidden">
              <ChevronRight
                className="h-4 w-4 shrink-0 text-[var(--color-muted)] transition-transform group-open:rotate-90"
                aria-hidden="true"
              />
              <span>Verified 20-item checklist verdicts &amp; quotes</span>
            </summary>
            <ol className="mt-3 divide-y divide-[var(--color-hairline)] text-xs">
              {readiness.items.map((item) => (
                <li key={item.itemKey} className="py-2 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onJumpToItem(item.itemKey)}
                      className="text-left font-medium text-[var(--color-ink)] hover:text-[var(--color-accent-ink)] hover:underline"
                    >
                      {item.number}. {item.label}
                      {!item.core ? (
                        <span className="ml-1.5 font-normal text-[var(--color-muted)]">
                          (Optional)
                        </span>
                      ) : null}
                    </button>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        item.status === "clear"
                          ? "bg-[var(--color-ok-surface)] text-[var(--color-ok)]"
                          : item.status === "ambiguous"
                            ? "bg-[var(--color-warn-surface)] text-[var(--color-warn)]"
                            : "bg-[#F0F1F5] text-[var(--color-slate)]"
                      }`}
                    >
                      {item.status === "clear"
                        ? "Clear"
                        : item.status === "ambiguous"
                          ? "Ambiguous"
                          : "Missing"}
                    </span>
                  </div>
                  {item.reason ? (
                    <p className="mt-1 text-[var(--color-slate)]">{item.reason}</p>
                  ) : null}
                  {item.quote ? (
                    <p className="mt-1 text-[11.5px] text-[var(--color-muted)]">
                      Verified quote: “{item.quote}”
                    </p>
                  ) : item.rejectedQuote ? (
                    <p className="mt-1 text-[11.5px] text-[var(--color-fail)]">
                      Unverified AI quote downgraded to missing: “{item.rejectedQuote}”
                    </p>
                  ) : null}
                </li>
              ))}
            </ol>
          </details>
        </div>
      ) : null}
    </section>
  );
}
