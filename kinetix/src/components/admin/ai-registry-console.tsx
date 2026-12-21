"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { AlertTriangle, CheckCircle2, Cpu, History, Radio, Save, ShieldAlert } from "lucide-react";
import type {
  AiConfigView,
  AiMonitorJobView,
  AiMonitorSnapshot,
  AiRegistryFunctionView,
  AiRegistryView,
} from "@/server/ai-admin-service";

const MONITOR_STATUSES = ["Queued", "Running", "Retrying", "Failed", "Completed", "BudgetExhausted"] as const;
type MonitorStatus = (typeof MONITOR_STATUSES)[number];

const STATUS_LABEL: Record<MonitorStatus, string> = {
  Queued: "Queued",
  Running: "Running",
  Retrying: "Retrying",
  Failed: "Failed",
  Completed: "Completed",
  BudgetExhausted: "Budget exhausted",
};

const STATUS_CHIP: Record<MonitorStatus, string> = {
  Queued: "bg-[var(--color-track)] text-[var(--color-slate)]",
  Running: "bg-[var(--color-accent-soft)] text-[var(--color-accent-ink)]",
  Retrying: "bg-[var(--color-warn-surface)] text-[var(--color-warn)]",
  Failed: "bg-[var(--color-fail-surface)] text-[var(--color-fail)]",
  Completed: "bg-[var(--color-ok-surface)] text-[var(--color-ok)]",
  BudgetExhausted: "bg-[var(--color-fail-surface)] text-[var(--color-fail)]",
};

const SILK = "linear-gradient(90deg, #7fd8d0 0%, #c9b8f0 55%, #5b4fd6 100%)";
const SILK_VERTICAL = "linear-gradient(180deg, #7fd8d0 0%, #c9b8f0 55%, #5b4fd6 100%)";

interface AiRegistryConsoleProps {
  initialRegistry: AiRegistryView;
  reasonMinLength: number;
}

interface ApiErrorPayload {
  error?: { code?: string; message?: string };
}

function percent(value: number | null, digits = 0): string {
  return value === null ? "—" : `${(value * 100).toFixed(digits)}%`;
}

function formatTokens(value: number): string {
  return new Intl.NumberFormat("en-US").format(value);
}

function formatLatency(ms: number | null): string {
  if (ms === null) return "—";
  return ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${ms} ms`;
}

function formatTime(iso: string | null): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-PK", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(date);
}

function StatusChip({ status }: { status: string }) {
  const known = (MONITOR_STATUSES as readonly string[]).includes(status) ? (status as MonitorStatus) : null;
  return (
    <span
      className={`inline-flex whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-medium ${
        known ? STATUS_CHIP[known] : STATUS_CHIP.Queued
      }`}
    >
      {known ? STATUS_LABEL[known] : status}
    </span>
  );
}

// ── Live job monitor ─────────────────────────────────────────────────────────

type MonitorConnection = "connecting" | "live" | "reconnecting";

function useAiMonitor() {
  const [jobs, setJobs] = useState<AiMonitorJobView[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [connection, setConnection] = useState<MonitorConnection>("connecting");
  const latest = useRef(new Map<string, AiMonitorJobView>());

  useEffect(() => {
    const source = new EventSource("/api/admin/ai/jobs/stream");
    source.addEventListener("open", () => setConnection("live"));
    source.addEventListener("error", () => setConnection("reconnecting"));
    source.addEventListener("snapshot", (event) => {
      const snapshot = JSON.parse((event as MessageEvent<string>).data) as AiMonitorSnapshot;
      latest.current = new Map(snapshot.jobs.map((j) => [j.id, j]));
      setJobs(snapshot.jobs);
      setCounts(snapshot.counts);
      setConnection("live");
    });
    source.addEventListener("job", (event) => {
      const { job } = JSON.parse((event as MessageEvent<string>).data) as { job: AiMonitorJobView };
      const previous = latest.current.get(job.id);
      if (previous && previous.updatedAt > job.updatedAt) return;
      latest.current.set(job.id, job);
      if (previous?.status !== job.status) {
        setCounts((c) => {
          const next = { ...c, [job.status]: (c[job.status] ?? 0) + 1 };
          if (previous) next[previous.status] = Math.max(0, (next[previous.status] ?? 0) - 1);
          return next;
        });
      }
      setJobs((current) => [job, ...current.filter((j) => j.id !== job.id)].slice(0, 25));
    });
    source.addEventListener("session_ended", () => {
      source.close();
      setConnection("reconnecting");
    });
    return () => source.close();
  }, []);

  return { jobs, counts, connection };
}

function JobMonitor() {
  const { jobs, counts, connection } = useAiMonitor();
  const connectionLabel =
    connection === "live" ? "Live" : connection === "connecting" ? "Connecting…" : "Reconnecting…";

  return (
    <section
      aria-labelledby="ai-monitor-heading"
      className="min-w-0 rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-hairline)] px-4 py-4 sm:px-6">
        <div className="flex items-center gap-2 text-[var(--color-ink)]">
          <Radio className="h-4 w-4 text-[var(--color-accent)]" aria-hidden="true" />
          <h2 id="ai-monitor-heading" className="text-base font-medium">
            Live AI jobs
          </h2>
        </div>
        <span
          role="status"
          aria-live="polite"
          className={`inline-flex items-center gap-1.5 text-xs font-medium ${
            connection === "live" ? "text-[var(--color-ok)]" : "text-[var(--color-warn)]"
          }`}
        >
          <span
            aria-hidden="true"
            className={`h-2 w-2 rounded-full ${
              connection === "live" ? "bg-[var(--color-ok)]" : "bg-[var(--color-warn)]"
            }`}
          />
          {connectionLabel}
        </span>
      </div>

      <dl className="grid grid-cols-2 gap-px border-b border-[var(--color-hairline)] bg-[var(--color-hairline)] sm:grid-cols-3 lg:grid-cols-6">
        {MONITOR_STATUSES.map((status) => (
          <div key={status} className="bg-[var(--color-surface)] px-4 py-3">
            <dt className="text-xs text-[var(--color-muted)]">{STATUS_LABEL[status]}</dt>
            <dd className="mt-0.5 text-lg font-medium tabular-nums text-[var(--color-ink)]">
              {counts[status] ?? 0}
            </dd>
          </div>
        ))}
      </dl>
      <p className="px-4 pt-3 text-xs text-[var(--color-muted)] sm:px-6">Counts cover jobs created this month.</p>

      {jobs.length === 0 ? (
        <p className="px-4 py-8 text-center text-sm text-[var(--color-muted)] sm:px-6">
          No AI jobs yet. New jobs appear here as soon as they are queued.
        </p>
      ) : (
        <div
          role="region"
          aria-label="Recent AI jobs table"
          tabIndex={0}
          className="mt-2 overflow-x-auto focus-visible:outline-offset-[-3px]"
        >
          <table className="w-full min-w-[640px] border-collapse text-left text-sm">
            <caption className="sr-only">Most recently updated AI jobs</caption>
            <thead>
              <tr className="border-y border-[var(--color-hairline)] bg-[var(--color-canvas)] text-xs font-medium text-[var(--color-muted)]">
                <th scope="col" className="px-4 py-2.5">Function</th>
                <th scope="col" className="px-4 py-2.5">Status</th>
                <th scope="col" className="px-4 py-2.5">Attempts</th>
                <th scope="col" className="px-4 py-2.5">Config</th>
                <th scope="col" className="px-4 py-2.5">Review</th>
                <th scope="col" className="px-4 py-2.5">Updated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-hairline)]">
              {jobs.map((job) => (
                <tr key={job.id} className="align-top">
                  <td className="px-4 py-2.5">
                    <span className="font-medium text-[var(--color-ink)]">{job.functionId}</span>
                    <span className="block text-xs text-[var(--color-muted)]">{job.functionName}</span>
                  </td>
                  <td className="px-4 py-2.5">
                    <StatusChip status={job.status} />
                    {job.errorCode ? (
                      <span className="mt-1 block text-xs text-[var(--color-muted)]">{job.errorCode}</span>
                    ) : null}
                  </td>
                  <td className="px-4 py-2.5 tabular-nums text-[var(--color-ink)]">{job.attempts}</td>
                  <td className="px-4 py-2.5 text-xs text-[var(--color-ink)]">
                    v{job.configVersion}
                    <span className="block text-[var(--color-muted)]">{job.model ?? "—"}</span>
                  </td>
                  <td className="px-4 py-2.5 text-xs">
                    {job.status !== "Completed" ? (
                      <span className="text-[var(--color-muted)]">—</span>
                    ) : job.needsHumanReview ? (
                      <span className="font-medium text-[var(--color-warn)]">Needs human review</span>
                    ) : (
                      <span className="text-[var(--color-ok)]">Above threshold</span>
                    )}
                    {job.confidence !== null ? (
                      <span className="block text-[var(--color-muted)]">
                        Confidence {job.confidence.toFixed(2)}
                      </span>
                    ) : null}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-xs text-[var(--color-muted)]">
                    {formatTime(job.updatedAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

// ── Function detail ──────────────────────────────────────────────────────────

function MetricsGrid({ fn, period }: { fn: AiRegistryFunctionView; period: string }) {
  const m = fn.metrics;
  const items = [
    { label: "Jobs", value: String(m.total), hint: m.active > 0 ? `${m.active} in progress` : "None in progress" },
    { label: "Success rate", value: percent(m.successRate), hint: `${m.completed} completed · ${m.failed + m.budgetExhausted} failed` },
    { label: "Avg confidence", value: m.avgConfidence === null ? "—" : m.avgConfidence.toFixed(2), hint: `Threshold ${fn.config.threshold.toFixed(2)}` },
    { label: "Needs human review", value: percent(m.interventionRate), hint: `${m.needsReview} of ${m.completed} results` },
    { label: "Avg latency", value: formatLatency(m.avgLatencyMs), hint: "Start to finish" },
    { label: "Tokens", value: formatTokens(m.tokens), hint: "Provider-reported" },
  ];
  return (
    <div>
      <h3 className="text-sm font-medium text-[var(--color-ink)]">Usage in {period}</h3>
      <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-4 border-y border-[var(--color-hairline)] py-4 min-[400px]:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => (
          <div key={item.label} className="min-w-0">
            <dt className="text-xs text-[var(--color-muted)]">{item.label}</dt>
            <dd className="mt-0.5 text-lg font-medium tabular-nums text-[var(--color-ink)]">{item.value}</dd>
            <dd className="text-xs break-words text-[var(--color-muted)]">{item.hint}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function ConfigEditor({
  fn,
  reasonMinLength,
  onSaved,
}: {
  fn: AiRegistryFunctionView;
  reasonMinLength: number;
  onSaved: (message: string) => Promise<void>;
}) {
  const [model, setModel] = useState(fn.config.model);
  const [threshold, setThreshold] = useState(String(fn.config.threshold));
  const [instructions, setInstructions] = useState(fn.config.instructions);
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reasonReady = reason.trim().replace(/\s+/g, " ").length >= reasonMinLength;
  const trimmedThreshold = threshold.trim();
  const parsedThreshold = trimmedThreshold === "" ? Number.NaN : Number(trimmedThreshold);
  const changed =
    model.trim() !== fn.config.model ||
    parsedThreshold !== fn.config.threshold ||
    instructions.trim() !== fn.config.instructions;
  const disabled = !fn.live;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (!changed) {
      setError("Change the model, threshold or instructions before saving a new version.");
      return;
    }
    if (!reasonReady) {
      setError(`Give a reason of at least ${reasonMinLength} characters.`);
      return;
    }
    const value = parsedThreshold;
    if (!Number.isFinite(value) || value < 0 || value > 1) {
      setError("The threshold must be between 0 and 1.");
      return;
    }
    setSaving(true);
    try {
      const response = await fetch(`/api/admin/ai/functions/${fn.id}/versions`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          model: model.trim(),
          instructions: instructions.trim(),
          threshold: value,
          reason,
          expectedVersion: fn.config.version,
        }),
      });
      const payload = (await response.json()) as ApiErrorPayload & { config?: AiConfigView };
      if (!response.ok) {
        setError(payload.error?.message ?? "The new version could not be saved.");
        return;
      }
      setReason("");
      await onSaved(`${fn.id} is now on version ${payload.config?.version ?? fn.config.version + 1}.`);
    } catch {
      setError("Network error while saving the new version.");
    } finally {
      setSaving(false);
    }
  }

  const fieldClass =
    "mt-1 min-h-[44px] w-full rounded-lg border border-[var(--color-field-border)] bg-[var(--color-surface)] px-3 py-2 text-base text-[var(--color-ink)] sm:text-sm disabled:cursor-not-allowed disabled:border-[var(--color-line-strong)] disabled:bg-[var(--color-canvas)] disabled:text-[var(--color-slate)]";

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-medium text-[var(--color-ink)]">
          Configuration · version {fn.config.version}
        </h3>
        <span className="text-xs text-[var(--color-muted)]">
          {fn.config.source === "admin"
            ? `Saved by ${fn.config.createdBy?.displayName ?? "an Admin"} · ${formatTime(fn.config.createdAt)}`
            : "Seeded from .env defaults"}
        </span>
      </div>

      {disabled ? (
        <p className="rounded-lg bg-[var(--color-canvas)] px-3.5 py-2.5 text-sm text-[var(--color-slate)]">
          {fn.id} ships in Increment 2. Its configuration is shown for reference and cannot be edited yet.
        </p>
      ) : null}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_180px]">
        <div>
          <label htmlFor={`ai-model-${fn.id}`} className="block text-xs font-medium text-[var(--color-ink)]">
            Model
          </label>
          <input
            id={`ai-model-${fn.id}`}
            value={model}
            disabled={disabled}
            onChange={(e) => setModel(e.target.value)}
            autoComplete="off"
            spellCheck={false}
            className={fieldClass}
          />
          <p className="mt-1 text-xs break-all text-[var(--color-muted)]">.env default: {fn.envModel}</p>
        </div>
        <div>
          <label htmlFor={`ai-threshold-${fn.id}`} className="block text-xs font-medium text-[var(--color-ink)]">
            Confidence threshold
          </label>
          <input
            id={`ai-threshold-${fn.id}`}
            type="number"
            inputMode="decimal"
            min={0}
            max={1}
            step={0.01}
            value={threshold}
            disabled={disabled}
            onChange={(e) => setThreshold(e.target.value)}
            aria-describedby={`ai-threshold-hint-${fn.id}`}
            className={fieldClass}
          />
          <p id={`ai-threshold-hint-${fn.id}`} className="mt-1 text-xs text-[var(--color-muted)]">
            Below this, results need human review.
          </p>
        </div>
      </div>

      <div>
        <label htmlFor={`ai-instructions-${fn.id}`} className="block text-xs font-medium text-[var(--color-ink)]">
          Instructions (prompt)
        </label>
        <textarea
          id={`ai-instructions-${fn.id}`}
          rows={5}
          value={instructions}
          disabled={disabled}
          onChange={(e) => setInstructions(e.target.value)}
          className={`${fieldClass} resize-y leading-relaxed`}
        />
      </div>

      {!disabled ? (
        <div>
          <label htmlFor={`ai-reason-${fn.id}`} className="block text-sm font-medium text-[var(--color-ink)]">
            Reason for this version <span className="text-[var(--color-fail)]">*</span>
          </label>
          <p id={`ai-reason-hint-${fn.id}`} className="mt-0.5 text-xs text-[var(--color-muted)]">
            Required, at least {reasonMinLength} characters. Saving adds version {fn.config.version + 1} and an
            audit event; earlier results keep the version they ran with.
          </p>
          <input
            id={`ai-reason-${fn.id}`}
            value={reason}
            required
            minLength={reasonMinLength}
            maxLength={500}
            onChange={(e) => setReason(e.target.value)}
            aria-describedby={`ai-reason-hint-${fn.id}`}
            className={fieldClass}
          />
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-lg bg-[var(--color-fail-surface)] px-3.5 py-2.5 text-sm text-[var(--color-fail)]"
        >
          <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      {!disabled ? (
        <button
          type="submit"
          disabled={saving}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[var(--color-accent)] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[var(--color-accent-hover)] disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Save className="h-4 w-4" aria-hidden="true" />
          <span>{saving ? "Saving version…" : `Save as version ${fn.config.version + 1}`}</span>
        </button>
      ) : null}
    </form>
  );
}

/** Remounted (via `key`) whenever the function or its version changes, so it starts in a loading state. */
function VersionHistory({ functionId }: { functionId: string }) {
  const [versions, setVersions] = useState<AiConfigView[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/admin/ai/functions/${functionId}/versions`, { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("failed");
        const payload = (await response.json()) as { versions: AiConfigView[] };
        if (!cancelled) setVersions(payload.versions);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [functionId]);

  return (
    <div>
      <h3 className="flex items-center gap-2 text-sm font-medium text-[var(--color-ink)]">
        <History className="h-4 w-4 text-[var(--color-accent)]" aria-hidden="true" />
        Version history
      </h3>
      {failed ? (
        <p className="mt-2 text-sm text-[var(--color-fail)]">Version history could not be loaded.</p>
      ) : versions === null ? (
        <p className="mt-2 text-sm text-[var(--color-muted)]">Loading versions…</p>
      ) : (
        <ol className="mt-2 divide-y divide-[var(--color-hairline)] border-y border-[var(--color-hairline)]">
          {versions.map((v) => (
            <li key={v.id} className="py-2.5 text-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                <span className="min-w-0 font-medium break-words text-[var(--color-ink)]">
                  v{v.version} · {v.model} · threshold {v.threshold.toFixed(2)}
                </span>
                <span className="text-xs text-[var(--color-muted)]">{formatTime(v.createdAt)}</span>
              </div>
              <p className="mt-0.5 break-words text-xs text-[var(--color-slate)]">
                {v.reason}
                {v.createdBy ? ` — ${v.createdBy.displayName}` : ""}
              </p>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

// ── Console ──────────────────────────────────────────────────────────────────

export function AiRegistryConsole({ initialRegistry, reasonMinLength }: AiRegistryConsoleProps) {
  const [registry, setRegistry] = useState(initialRegistry);
  const [selectedId, setSelectedId] = useState<string>(initialRegistry.functions[0]?.id ?? "AG-01");
  const [notice, setNotice] = useState<string | null>(null);
  const [historyKey, setHistoryKey] = useState(0);

  const selected = useMemo(
    () => registry.functions.find((f) => f.id === selectedId) ?? registry.functions[0],
    [registry, selectedId],
  );
  const total = registry.functions.length;
  const live = registry.liveCount;
  const threadPercent = total > 0 ? Math.round((live / total) * 100) : 0;
  const budget = registry.budget;
  const budgetPercent = Math.min(100, Math.round(budget.ratio * 100));

  const refresh = useCallback(async (message: string) => {
    const response = await fetch("/api/admin/ai", { cache: "no-store" });
    if (response.ok) {
      const payload = (await response.json()) as { registry: AiRegistryView };
      setRegistry(payload.registry);
    }
    setHistoryKey((k) => k + 1);
    setNotice(message);
  }, []);

  const budgetTone =
    budget.state === "exhausted"
      ? { label: "Exhausted", chip: STATUS_CHIP.Failed }
      : budget.state === "alert"
        ? { label: `Over ${budget.alertPercent}%`, chip: STATUS_CHIP.Retrying }
        : { label: "Within budget", chip: STATUS_CHIP.Completed };

  if (!selected) return null;

  return (
    <>
      <aside
        aria-label="AI function registry"
        className="w-full shrink-0 border-b border-[var(--color-hairline)] bg-[var(--color-surface)] px-4 py-4 md:sticky md:top-0 md:h-screen md:w-[268px] md:overflow-y-auto md:border-r md:border-b-0 md:py-5 md:pr-4 md:pl-5"
      >
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="whitespace-nowrap text-[15px] font-medium text-[var(--color-ink)] tabular-nums">
            AI registry {live}/{total}
          </h2>
          <span className="whitespace-nowrap text-xs text-[var(--color-muted)]">Live now</span>
        </div>

        <div
          role="progressbar"
          aria-label="AI functions live in this increment"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={threadPercent}
          className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[var(--color-track)] md:hidden"
        >
          <div className="h-full rounded-full" style={{ width: `${threadPercent}%`, backgroundImage: SILK }} />
        </div>

        <div className="mt-3 md:hidden">
          <label htmlFor="ai-function-select" className="block text-xs font-medium text-[var(--color-muted)]">
            Function
          </label>
          <select
            id="ai-function-select"
            value={selected.id}
            onChange={(e) => {
              setSelectedId(e.target.value);
              setNotice(null);
            }}
            className="mt-1 min-h-[44px] w-full rounded-lg border border-[var(--color-field-border)] bg-[var(--color-surface)] px-3 py-2 text-base text-[var(--color-ink)] sm:text-sm"
          >
            {registry.functions.map((fn) => (
              <option key={fn.id} value={fn.id}>
                {fn.id} · {fn.name} · {fn.availability}
                {fn.drift ? " · differs from .env" : ""}
              </option>
            ))}
          </select>
        </div>

        <div className="relative mt-5 hidden md:block">
          <span aria-hidden="true" className="absolute top-3 bottom-3 left-[7px] w-[3px] rounded-full bg-[var(--color-track)]" />
          <span
            aria-hidden="true"
            className="absolute top-3 left-[7px] w-[3px] rounded-full"
            style={{ height: `calc(${threadPercent}% - 12px)`, backgroundImage: SILK_VERTICAL }}
          />
          <ol aria-label="Registered AI functions" className="relative space-y-1">
            {registry.functions.map((fn, index) => {
              const isSelected = fn.id === selected.id;
              const firstLater = !fn.live && (index === 0 || registry.functions[index - 1]?.live);
              return (
                <li key={fn.id} className="relative">
                  {firstLater ? (
                    <p className="mt-3 mb-1 pl-6 text-xs font-medium text-[var(--color-muted)]">
                      Increment 2
                    </p>
                  ) : null}
                  <button
                    type="button"
                    aria-current={isSelected ? "true" : undefined}
                    onClick={() => {
                      setSelectedId(fn.id);
                      setNotice(null);
                    }}
                    className={`relative flex min-h-[44px] w-full items-start gap-3 rounded-lg py-2 pr-2.5 pl-6 text-left transition-colors hover:bg-[var(--color-canvas)] ${
                      isSelected ? "bg-[var(--color-accent-soft)] hover:bg-[var(--color-accent-soft)]" : ""
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`absolute top-3 left-[2px] h-3.5 w-3.5 rounded-full border-2 ${
                        fn.live
                          ? "border-[var(--color-accent)] bg-[var(--color-accent)]"
                          : "border-[var(--color-line-strong)] bg-white"
                      }`}
                    />
                    <span className="min-w-0">
                      <span className={`block text-[13px] leading-snug text-[var(--color-ink)] ${isSelected ? "font-medium" : "font-normal"}`}>
                        {fn.id} · {fn.name}
                      </span>
                      <span className="block truncate text-xs text-[var(--color-muted)]">
                        {fn.live ? `Live · v${fn.config.version} · ${fn.config.model}` : "Increment 2 · not runnable"}
                      </span>
                      {fn.drift ? (
                        <span className="mt-0.5 block text-xs font-medium text-[var(--color-warn)]">Differs from .env</span>
                      ) : null}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      </aside>

      <main
        id="admin-main"
        tabIndex={-1}
        className="min-w-0 flex-1 px-4 pt-5 pb-[calc(88px+env(safe-area-inset-bottom,0px))] sm:px-7 sm:pt-7 md:pb-8"
      >
        <div className="mx-auto max-w-5xl space-y-5">
          <header className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3 border-b border-[var(--color-hairline)] pb-4">
            <div className="min-w-0">
              <h1 className="text-2xl font-medium tracking-tight text-[var(--color-ink)]">AI registry</h1>
              <p className="mt-1 text-sm text-[var(--color-muted)]">
                Twelve registered functions, their monthly budget and the live job monitor.
              </p>
            </div>
            <div className="inline-flex items-center gap-2 rounded-lg border border-[var(--color-hairline)] bg-[var(--color-surface)] px-3 py-2 text-xs font-medium text-[var(--color-slate)]">
              <Cpu className="h-3.5 w-3.5 shrink-0 text-[var(--color-accent)]" aria-hidden="true" />
              <span>Every change is a new audited version</span>
            </div>
          </header>

          {registry.drift.length > 0 ? (
            <div
              role="status"
              className="flex items-start gap-3 rounded-xl border border-[var(--color-warn-line)] bg-[var(--color-warn-surface)] px-4 py-3.5 text-sm text-[var(--color-warn)]"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <p className="font-medium">
                  {registry.drift.length === 1
                    ? "1 function differs from the .env defaults"
                    : `${registry.drift.length} functions differ from the .env defaults`}
                </p>
                <p className="mt-0.5 text-[var(--color-ink)]">
                  The saved configuration is used; .env only seeds version 1.
                </p>
                <ul className="mt-1.5 space-y-0.5 break-words text-[var(--color-ink)]">
                  {registry.drift.map((d) => (
                    <li key={d.functionId}>
                      <span className="font-medium">{d.functionId}</span>: active {d.activeModel}, .env {d.envModel}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : null}

          <section
            aria-labelledby="ai-budget-heading"
            className="min-w-0 rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] p-4 sm:p-6"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <h2 id="ai-budget-heading" className="text-base font-medium text-[var(--color-ink)]">
                Monthly token budget · {budget.periodMonth}
              </h2>
              <span className={`inline-flex rounded-md px-2 py-0.5 text-xs font-medium ${budgetTone.chip}`}>
                {budgetTone.label}
              </span>
            </div>
            <p className="mt-2 text-sm text-[var(--color-ink)]">
              <span className="text-lg font-medium tabular-nums text-[var(--color-ink)]">{formatTokens(budget.used)}</span>{" "}
              of {formatTokens(budget.budget)} tokens used ({budgetPercent}%)
            </p>
            <div
              role="meter"
              aria-label="Monthly AI token budget used"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={budgetPercent}
              aria-valuetext={`${budgetPercent}% used`}
              className="relative mt-3 h-2 w-full rounded-full bg-[var(--color-track)]"
            >
              <div className="h-full rounded-full" style={{ width: `${budgetPercent}%`, backgroundImage: SILK }} />
              <span
                aria-hidden="true"
                className="absolute -top-1 h-4 w-[2px] bg-[var(--color-warn)]"
                style={{ left: `${budget.alertPercent}%` }}
              />
            </div>
            <p className="mt-2 text-xs text-[var(--color-muted)]">
              Admins get one email and in-app alert per month at {budget.alertPercent}%. At 100%, new jobs are
              refused until next month.
            </p>
          </section>

          <section
            aria-labelledby="ai-function-heading"
            className="min-w-0 space-y-6 rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] p-4 sm:p-6"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 id="ai-function-heading" className="text-lg font-medium text-[var(--color-ink)]">
                  {selected.id} · {selected.name}
                </h2>
                <p className="mt-0.5 text-xs text-[var(--color-muted)]">
                  {selected.tier === "embedding" ? "Embedding" : selected.tier === "primary" ? "Primary" : "Fast"} model tier
                </p>
              </div>
              <span
                className={`inline-flex rounded-md px-2 py-0.5 text-xs font-medium ${
                  selected.live ? STATUS_CHIP.Completed : STATUS_CHIP.Queued
                }`}
              >
                {selected.availability}
              </span>
            </div>

            {notice ? (
              <div
                role="status"
                className="flex items-center gap-2 rounded-lg bg-[var(--color-ok-surface)] px-3.5 py-2.5 text-sm text-[var(--color-ok)]"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{notice}</span>
              </div>
            ) : null}

            {selected.drift ? (
              <p className="flex items-start gap-2 text-sm text-[var(--color-warn)]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  Active model {selected.drift.activeModel} differs from the .env default {selected.drift.envModel}.
                </span>
              </p>
            ) : null}

            <MetricsGrid fn={selected} period={registry.metricsPeriod} />
            <ConfigEditor
              key={`${selected.id}-${selected.config.version}`}
              fn={selected}
              reasonMinLength={reasonMinLength}
              onSaved={refresh}
            />
            <VersionHistory key={`${selected.id}-${historyKey}`} functionId={selected.id} />
          </section>

          <JobMonitor />
        </div>
      </main>
    </>
  );
}
