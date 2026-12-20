"use client";

import { useState, type FormEvent } from "react";
import {
  CheckCircle2,
  Download,
  Lock,
  ScrollText,
  Search,
  ShieldAlert,
} from "lucide-react";

export interface SerializedAuditEvent {
  id: string;
  actorId: string | null;
  action: string;
  targetType: string;
  targetId: string;
  outcome: string;
  reason: string | null;
  detail: unknown;
  at: string;
}

interface AuditQueryResponse {
  purpose?: string;
  auditEventId?: string;
  events?: SerializedAuditEvent[];
  error?: {
    code?: string;
    message?: string;
  };
}

interface AuditLogViewerProps {
  adminEmail: string;
}

function buildFilterSearchParams(filters: {
  purpose: string;
  action: string;
  targetType: string;
  from: string;
  to: string;
  limit: string;
}): URLSearchParams {
  const params = new URLSearchParams();
  params.set("purpose", filters.purpose.trim());
  if (filters.action.trim()) params.set("action", filters.action.trim());
  if (filters.targetType.trim()) {
    params.set("targetType", filters.targetType.trim());
  }
  if (filters.from) {
    params.set("from", new Date(filters.from).toISOString());
  }
  if (filters.to) {
    params.set("to", new Date(filters.to).toISOString());
  }
  if (filters.limit.trim()) {
    params.set("limit", filters.limit.trim());
  }
  return params;
}

export function AuditLogViewer({ adminEmail }: AuditLogViewerProps) {
  const [purpose, setPurpose] = useState("");
  const [action, setAction] = useState("");
  const [targetType, setTargetType] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [limit, setLimit] = useState("100");

  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [events, setEvents] = useState<SerializedAuditEvent[] | null>(null);
  const [lastAuditEventId, setLastAuditEventId] = useState<string | null>(null);

  const normalizedPurpose = purpose.trim().replace(/\s+/g, " ");
  const hasValidPurpose = normalizedPurpose.length >= 5;

  async function handleInspect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);

    if (!hasValidPurpose) {
      setErrorMessage(
        "Enter an audit purpose of at least 5 characters before loading audit events.",
      );
      return;
    }

    setLoading(true);
    try {
      const params = buildFilterSearchParams({
        purpose,
        action,
        targetType,
        from,
        to,
        limit,
      });

      const response = await fetch(`/api/admin/audit?${params.toString()}`, {
        method: "GET",
        cache: "no-store",
      });
      const payload = (await response.json()) as AuditQueryResponse;

      if (!response.ok) {
        setErrorMessage(
          payload.error?.message ?? "Unable to load audit log events.",
        );
        return;
      }

      setEvents(payload.events ?? []);
      setLastAuditEventId(payload.auditEventId ?? null);
      setStatusMessage(
        `Loaded ${payload.events?.length ?? 0} event(s). View logged as ${payload.auditEventId ?? "recorded"}.`,
      );
    } catch {
      setErrorMessage("Network error while querying audit events.");
    } finally {
      setLoading(false);
    }
  }

  async function handleExportCsv() {
    setErrorMessage(null);
    setStatusMessage(null);

    if (!hasValidPurpose) {
      setErrorMessage(
        "Enter an audit purpose of at least 5 characters before exporting CSV.",
      );
      return;
    }

    setExporting(true);
    try {
      const params = buildFilterSearchParams({
        purpose,
        action,
        targetType,
        from,
        to,
        limit,
      });

      const response = await fetch(
        `/api/admin/audit/export?${params.toString()}`,
        {
          method: "GET",
          cache: "no-store",
        },
      );

      if (!response.ok) {
        const payload = (await response.json()) as AuditQueryResponse;
        setErrorMessage(
          payload.error?.message ?? "Unable to export audit log CSV.",
        );
        return;
      }

      const csvText = await response.text();
      const exportAuditId = response.headers.get("X-Audit-Event-Id");
      const disposition = response.headers.get("Content-Disposition") ?? "";
      const filenameMatch = disposition.match(/filename="([^"]+)"/);
      const filename = filenameMatch?.[1] ?? "kinetix-audit-log.csv";

      const blob = new Blob([csvText], { type: "text/csv;charset=utf-8;" });
      const blobUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = blobUrl;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(blobUrl);

      setLastAuditEventId(exportAuditId);
      setStatusMessage(
        `Exported ${filename} with formula neutralization enabled. Export logged as ${exportAuditId ?? "recorded"}.`,
      );
    } catch {
      setErrorMessage("Network error while exporting audit CSV.");
    } finally {
      setExporting(false);
    }
  }

  const gateSteps = [
    {
      label: "Admin session verified",
      detail: adminEmail,
      done: true,
    },
    {
      label: "State audit purpose",
      detail: hasValidPurpose ? "Ready (>= 5 chars)" : "Required before access",
      done: hasValidPurpose,
    },
    {
      label: "Inspection recorded",
      detail: lastAuditEventId ? lastAuditEventId : "Logged on view or export",
      done: Boolean(lastAuditEventId),
    },
  ];
  const completedSteps = gateSteps.filter((step) => step.done).length;
  const progressPercent = Math.round((completedSteps / gateSteps.length) * 100);

  return (
    <>
      <aside
        aria-label="Audit access gate"
        className="w-full shrink-0 border-b border-[var(--color-hairline)] bg-[var(--color-surface)] p-5 md:w-[268px] md:border-r md:border-b-0 md:p-6"
      >
        <div className="flex items-baseline justify-between">
          <h2 className="text-sm font-medium text-[var(--color-rail)]">
            Audit Gate {completedSteps}/{gateSteps.length}
          </h2>
          <span className="text-xs text-[var(--color-muted)]">Append-only</span>
        </div>

        <div
          aria-hidden="true"
          className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[var(--color-track)] md:hidden"
        >
          <div
            className="h-full rounded-full"
            style={{
              width: `${progressPercent}%`,
              backgroundImage:
                "linear-gradient(90deg, #7fd8d0 0%, #c9b8f0 55%, #5b4fd6 100%)",
            }}
          />
        </div>

        <ol className="relative mt-5 hidden space-y-3 md:block">
          <span
            aria-hidden="true"
            className="absolute top-3 bottom-3 left-[7px] w-[3px] rounded-full bg-[var(--color-track)]"
          />
          <span
            aria-hidden="true"
            className="absolute top-3 left-[7px] w-[3px] rounded-full"
            style={{
              height: `calc(${progressPercent}% - 12px)`,
              backgroundImage:
                "linear-gradient(180deg, #7fd8d0 0%, #c9b8f0 55%, #5b4fd6 100%)",
            }}
          />
          {gateSteps.map((step, index) => {
            const isCurrent =
              !step.done && gateSteps.slice(0, index).every((prev) => prev.done);
            return (
              <li
                key={step.label}
                className={`relative flex items-start gap-3 rounded-lg py-2 pr-2.5 pl-6 ${
                  isCurrent ? "bg-[var(--color-accent-soft)]" : ""
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`absolute top-3 left-[2px] h-3.5 w-3.5 rounded-full border-2 ${
                    step.done
                      ? "border-[var(--color-accent)] bg-[var(--color-accent)]"
                      : "border-[#d7d9e3] bg-white"
                  }`}
                />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[var(--color-ink)]">
                    {step.label}
                  </p>
                  <p className="truncate text-xs text-[var(--color-muted)]">
                    {step.detail}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      </aside>

      <main className="flex-1 px-5 py-6 sm:px-8 sm:py-8">
        <div className="mx-auto max-w-5xl space-y-6">
          <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--color-hairline)] pb-5">
            <div>
              <p className="text-xs font-medium tracking-[0.14em] text-[var(--color-accent)] uppercase">
                Admin Control Tower
              </p>
              <h1 className="mt-1 text-2xl font-medium tracking-tight text-[var(--color-rail)]">
                Append-only audit log
              </h1>
            </div>
            <div className="inline-flex items-center gap-2 rounded-lg border border-[var(--color-hairline)] bg-[var(--color-surface)] px-3 py-1.5 text-xs font-medium text-[var(--color-muted)]">
              <Lock className="h-3.5 w-3.5 text-[var(--color-accent)]" aria-hidden="true" />
              <span>UPDATE &amp; DELETE blocked at DB trigger</span>
            </div>
          </header>

          <section className="rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] p-6">
            <form onSubmit={handleInspect} className="space-y-4" noValidate>
              <div>
                <label
                  htmlFor="audit-purpose"
                  className="block text-sm font-medium text-[var(--color-ink)]"
                >
                  Audit purpose <span className="text-[var(--color-fail)]">*</span>
                </label>
                <p className="mt-0.5 text-xs text-[var(--color-muted)]">
                  Required before viewing or exporting events (minimum 5
                  characters). Every view and CSV export records a new audit
                  event with this purpose.
                </p>
                <input
                  id="audit-purpose"
                  name="purpose"
                  type="text"
                  required
                  minLength={5}
                  maxLength={500}
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  placeholder="e.g. Investigating admin provisioning and verification review activity"
                  className="mt-2 w-full rounded-lg border border-[var(--color-hairline)] bg-[var(--color-surface)] px-3.5 py-2.5 text-sm text-[var(--color-ink)] placeholder:text-[var(--color-muted)]/70 focus:border-[var(--color-accent)] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
                <div>
                  <label
                    htmlFor="audit-action"
                    className="block text-xs font-medium text-[var(--color-muted)]"
                  >
                    Action filter
                  </label>
                  <input
                    id="audit-action"
                    name="action"
                    type="text"
                    value={action}
                    onChange={(e) => setAction(e.target.value)}
                    placeholder="ADMIN_PROVISIONED"
                    className="mt-1 w-full rounded-lg border border-[var(--color-hairline)] bg-[var(--color-surface)] px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-accent)] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="audit-target-type"
                    className="block text-xs font-medium text-[var(--color-muted)]"
                  >
                    Target type
                  </label>
                  <input
                    id="audit-target-type"
                    name="targetType"
                    type="text"
                    value={targetType}
                    onChange={(e) => setTargetType(e.target.value)}
                    placeholder="Account"
                    className="mt-1 w-full rounded-lg border border-[var(--color-hairline)] bg-[var(--color-surface)] px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-accent)] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="audit-from"
                    className="block text-xs font-medium text-[var(--color-muted)]"
                  >
                    From
                  </label>
                  <input
                    id="audit-from"
                    name="from"
                    type="datetime-local"
                    value={from}
                    onChange={(e) => setFrom(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[var(--color-hairline)] bg-[var(--color-surface)] px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-accent)] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="audit-to"
                    className="block text-xs font-medium text-[var(--color-muted)]"
                  >
                    To
                  </label>
                  <input
                    id="audit-to"
                    name="to"
                    type="datetime-local"
                    value={to}
                    onChange={(e) => setTo(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[var(--color-hairline)] bg-[var(--color-surface)] px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-accent)] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="audit-limit"
                    className="block text-xs font-medium text-[var(--color-muted)]"
                  >
                    Row limit
                  </label>
                  <input
                    id="audit-limit"
                    name="limit"
                    type="number"
                    min={1}
                    max={500}
                    value={limit}
                    onChange={(e) => setLimit(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[var(--color-hairline)] bg-[var(--color-surface)] px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-accent)] focus:outline-none"
                  />
                </div>
              </div>

              {errorMessage ? (
                <div
                  role="alert"
                  aria-live="polite"
                  className="flex items-center gap-2 rounded-lg bg-[var(--color-fail-surface)] px-3.5 py-2.5 text-sm text-[var(--color-fail)]"
                >
                  <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{errorMessage}</span>
                </div>
              ) : null}

              {statusMessage ? (
                <div
                  role="status"
                  aria-live="polite"
                  className="flex items-center gap-2 rounded-lg bg-[var(--color-ok-surface)] px-3.5 py-2.5 text-sm text-[var(--color-ok)]"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{statusMessage}</span>
                </div>
              ) : null}

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="submit"
                  disabled={loading || exporting}
                  className="inline-flex items-center gap-2 rounded-lg bg-[var(--color-accent)] px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Search className="h-4 w-4" aria-hidden="true" />
                  <span>{loading ? "Loading events…" : "View audit log"}</span>
                </button>

                <button
                  type="button"
                  onClick={handleExportCsv}
                  disabled={loading || exporting}
                  className="inline-flex items-center gap-2 rounded-lg border border-[var(--color-hairline)] bg-[var(--color-surface)] px-4 py-2 text-sm font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-canvas)] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>{exporting ? "Exporting CSV…" : "Export CSV"}</span>
                </button>
              </div>
            </form>
          </section>

          <section className="rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)]">
            <div className="flex items-center justify-between border-b border-[var(--color-hairline)] px-6 py-4">
              <div className="flex items-center gap-2 text-[var(--color-rail)]">
                <ScrollText
                  className="h-4 w-4 text-[var(--color-accent)]"
                  aria-hidden="true"
                />
                <h2 className="text-base font-medium">Audit events</h2>
              </div>
              <span className="text-xs text-[var(--color-muted)]">
                {events === null
                  ? "Locked until purpose submitted"
                  : `${events.length} event(s)`}
              </span>
            </div>

            {events === null ? (
              <div className="px-6 py-10 text-center">
                <p className="text-sm font-medium text-[var(--color-ink)]">
                  Audit events are hidden until you state an inspection purpose.
                </p>
                <p className="mt-1 text-xs text-[var(--color-muted)]">
                  Enter a purpose above and select &ldquo;View audit log&rdquo;
                  or &ldquo;Export CSV&rdquo;.
                </p>
              </div>
            ) : events.length === 0 ? (
              <div className="px-6 py-10 text-center text-sm text-[var(--color-muted)]">
                No audit events matched the selected filters.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[var(--color-hairline)] bg-[var(--color-canvas)] text-xs font-medium text-[var(--color-muted)]">
                      <th className="px-4 py-3">Timestamp (UTC)</th>
                      <th className="px-4 py-3">Action</th>
                      <th className="px-4 py-3">Target</th>
                      <th className="px-4 py-3">Actor</th>
                      <th className="px-4 py-3">Outcome</th>
                      <th className="px-4 py-3">Reason</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-hairline)]">
                    {events.map((evt) => (
                      <tr key={evt.id} className="align-top">
                        <td className="whitespace-nowrap px-4 py-3 text-xs text-[var(--color-muted)]">
                          {new Date(evt.at).toISOString().replace("T", " ").slice(0, 19)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 font-medium text-[var(--color-rail)]">
                          {evt.action}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs text-[var(--color-ink)]">
                          <span>{evt.targetType}</span>
                          <span className="text-[var(--color-muted)]">
                            {" "}
                            / {evt.targetId}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs text-[var(--color-muted)]">
                          {evt.actorId ?? "system"}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <span
                            className={
                              evt.outcome === "Success"
                                ? "inline-flex rounded-md bg-[var(--color-ok-surface)] px-2 py-0.5 text-xs font-medium text-[var(--color-ok)]"
                                : "inline-flex rounded-md bg-[var(--color-fail-surface)] px-2 py-0.5 text-xs font-medium text-[var(--color-fail)]"
                            }
                          >
                            {evt.outcome}
                          </span>
                        </td>
                        <td className="max-w-xs break-words px-4 py-3 text-xs text-[var(--color-ink)]">
                          {evt.reason ?? "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      </main>
    </>
  );
}
