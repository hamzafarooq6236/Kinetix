"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AlertCircle, CheckCircle2, Laptop, LogOut, Trash2 } from "lucide-react";

export interface SerializedSessionItem {
  id: string;
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
  ipAddress: string | null;
  userAgent: string | null;
  isCurrent: boolean;
}

interface ActiveSessionsPanelProps {
  initialSessions: SerializedSessionItem[];
  timezone: string;
}

function formatInTimezone(iso: string, timezone: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: timezone,
      timeZoneName: "short",
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "UTC",
      timeZoneName: "short",
    }).format(date);
  }
}

function summarizeDevice(userAgent: string | null): string {
  if (!userAgent || !userAgent.trim()) {
    return "Browser session";
  }
  const clean = userAgent.trim();
  return clean.length > 72 ? `${clean.slice(0, 69)}…` : clean;
}

export function ActiveSessionsPanel({
  initialSessions,
  timezone,
}: ActiveSessionsPanelProps) {
  const router = useRouter();
  const [sessions, setSessions] =
    useState<SerializedSessionItem[]>(initialSessions);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [revokingOthers, setRevokingOthers] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const otherSessionCount = sessions.filter((s) => !s.isCurrent).length;

  async function handleRevokeSession(sessionId: string, isCurrent: boolean) {
    setErrorMessage(null);
    setStatusMessage(null);
    setBusyId(sessionId);

    try {
      const response = await fetch(
        `/api/account/sessions/${encodeURIComponent(sessionId)}`,
        {
          method: "DELETE",
        },
      );

      if (response.status === 401) {
        router.push("/signin");
        router.refresh();
        return;
      }

      const payload = (await response.json()) as {
        revokedCurrent?: boolean;
        error?: { message?: string };
      };

      if (!response.ok) {
        setErrorMessage(
          payload.error?.message ?? "Unable to revoke that session.",
        );
        return;
      }

      if (isCurrent || payload.revokedCurrent) {
        router.push("/signin");
        router.refresh();
        return;
      }

      setSessions((prev) => prev.filter((item) => item.id !== sessionId));
      setStatusMessage("Session revoked immediately.");
      router.refresh();
    } catch {
      setErrorMessage(
        "Network error while revoking session. Please try again.",
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleRevokeOthers() {
    setErrorMessage(null);
    setStatusMessage(null);
    setRevokingOthers(true);

    try {
      const response = await fetch("/api/account/sessions", {
        method: "DELETE",
      });

      if (response.status === 401) {
        router.push("/signin");
        router.refresh();
        return;
      }

      const payload = (await response.json()) as {
        revokedCount?: number;
        error?: { message?: string };
      };

      if (!response.ok) {
        setErrorMessage(
          payload.error?.message ?? "Unable to revoke other sessions.",
        );
        return;
      }

      setSessions((prev) => prev.filter((item) => item.isCurrent));
      const count = payload.revokedCount ?? 0;
      setStatusMessage(
        count === 1
          ? "1 other session revoked immediately."
          : `${count} other sessions revoked immediately.`,
      );
      router.refresh();
    } catch {
      setErrorMessage(
        "Network error while revoking other sessions. Please try again.",
      );
    } finally {
      setRevokingOthers(false);
    }
  }

  return (
    <section className="rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--color-hairline)] pb-4">
        <div className="min-w-0">
          <h2 className="text-base font-medium text-[var(--color-ink)] tabular-nums">
            Active sessions ({sessions.length})
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[var(--color-slate)]">
            Sessions expire after 30 idle minutes or 24 hours maximum. Revoking
            a session terminates access immediately.
          </p>
        </div>

        <button
          type="button"
          onClick={handleRevokeOthers}
          disabled={revokingOthers || otherSessionCount === 0}
          className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-[var(--color-line-strong)] bg-[var(--color-surface)] px-3.5 py-2 text-xs font-medium text-[var(--color-ink)] tabular-nums transition-colors hover:bg-[var(--color-canvas)] disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-[38px]"
        >
          <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            {revokingOthers
              ? "Revoking…"
              : `Revoke other sessions (${otherSessionCount})`}
          </span>
        </button>
      </div>

      {statusMessage ? (
        <div
          role="status"
          aria-live="polite"
          className="mt-4 flex items-start gap-2.5 rounded-lg border border-[#B9DECB] bg-[var(--color-ok-surface)] px-3.5 py-2.5 text-sm text-[var(--color-ok)]"
        >
          <CheckCircle2
            className="mt-0.5 h-4 w-4 shrink-0"
            aria-hidden="true"
          />
          <span>{statusMessage}</span>
        </div>
      ) : null}

      {errorMessage ? (
        <div
          role="alert"
          aria-live="polite"
          className="mt-4 flex items-start gap-2.5 rounded-lg border border-[#F3C7C1] bg-[var(--color-fail-surface)] px-3.5 py-2.5 text-sm text-[var(--color-fail)]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      ) : null}

      {sessions.length === 0 ? (
        <p className="mt-4 text-sm text-[var(--color-muted)]">
          No active sessions found.
        </p>
      ) : (
        <>
          {/* Phone stacked layout (320px - 639px): hairline-divided rows, zero horizontal overflow */}
          <ul className="mt-4 divide-y divide-[var(--color-hairline)] sm:hidden">
            {sessions.map((item) => {
              const device = summarizeDevice(item.userAgent);
              const revokeAriaLabel = item.isCurrent
                ? `Revoke current session (${device})`
                : `Revoke session on ${device}`;
              return (
                <li
                  key={item.id}
                  className={`py-4 first:pt-1 last:pb-1 ${
                    item.isCurrent
                      ? "-mx-5 bg-[var(--color-accent-soft)]/50 px-5"
                      : ""
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <Laptop
                      className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-accent)]"
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-sm font-medium text-[var(--color-ink)]">
                        {device}
                      </p>
                      {item.isCurrent ? (
                        <span className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-[var(--color-accent-soft)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--color-accent-ink)]">
                          <span
                            aria-hidden="true"
                            className="h-1.5 w-1.5 rounded-full bg-current"
                          />
                          Current session
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <dl className="mt-3 space-y-1.5 text-xs">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <dt className="text-[var(--color-muted)]">IP address</dt>
                      <dd className="break-all text-[var(--color-slate)] tabular-nums">
                        {item.ipAddress ?? "Recorded at sign-in"}
                      </dd>
                    </div>
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <dt className="text-[var(--color-muted)]">Started</dt>
                      <dd className="text-[var(--color-slate)] tabular-nums">
                        {formatInTimezone(item.createdAt, timezone)}
                      </dd>
                    </div>
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <dt className="text-[var(--color-muted)]">Idle expiry</dt>
                      <dd className="text-[var(--color-slate)] tabular-nums">
                        {formatInTimezone(item.expiresAt, timezone)}
                      </dd>
                    </div>
                  </dl>

                  <div className="mt-3">
                    <button
                      type="button"
                      onClick={() =>
                        handleRevokeSession(item.id, item.isCurrent)
                      }
                      disabled={busyId === item.id}
                      aria-label={revokeAriaLabel}
                      className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg border border-[#F3C7C1] bg-[var(--color-surface)] px-3 py-2 text-xs font-medium text-[var(--color-fail)] transition-colors hover:bg-[var(--color-fail-surface)] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {busyId === item.id ? "Revoking…" : "Revoke"}
                      </span>
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>

          {/* Tablet & desktop semantic data table */}
          <div className="mt-4 hidden sm:block">
            <table className="w-full border-collapse text-left text-sm">
              <caption className="sr-only">
                Active account sessions and expiry times
              </caption>
              <thead>
                <tr className="border-b border-[var(--color-hairline)] text-xs font-medium text-[var(--color-muted)]">
                  <th scope="col" className="py-2.5 pr-4 font-medium">
                    Device &amp; status
                  </th>
                  <th scope="col" className="py-2.5 pr-4 font-medium">
                    IP address
                  </th>
                  <th scope="col" className="py-2.5 pr-4 font-medium">
                    Started
                  </th>
                  <th scope="col" className="py-2.5 pr-4 font-medium">
                    Idle expiry
                  </th>
                  <th scope="col" className="py-2.5 text-right font-medium">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-hairline)]">
                {sessions.map((item) => {
                  const device = summarizeDevice(item.userAgent);
                  const revokeAriaLabel = item.isCurrent
                    ? `Revoke current session (${device})`
                    : `Revoke session on ${device}`;
                  return (
                    <tr
                      key={item.id}
                      className={
                        item.isCurrent ? "bg-[var(--color-accent-soft)]/50" : ""
                      }
                    >
                      <td className="py-3 pr-4 align-top">
                        <div className="flex items-start gap-2.5">
                          <Laptop
                            className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-accent)]"
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <p className="break-words font-medium text-[var(--color-ink)]">
                              {device}
                            </p>
                            {item.isCurrent ? (
                              <span className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-[var(--color-accent-soft)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--color-accent-ink)]">
                                <span
                                  aria-hidden="true"
                                  className="h-1.5 w-1.5 rounded-full bg-current"
                                />
                                Current session
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </td>
                      <td className="py-3 pr-4 align-top text-xs text-[var(--color-slate)] tabular-nums">
                        {item.ipAddress ?? "Recorded at sign-in"}
                      </td>
                      <td className="py-3 pr-4 align-top text-xs text-[var(--color-slate)] tabular-nums">
                        {formatInTimezone(item.createdAt, timezone)}
                      </td>
                      <td className="py-3 pr-4 align-top text-xs text-[var(--color-slate)] tabular-nums">
                        {formatInTimezone(item.expiresAt, timezone)}
                      </td>
                      <td className="py-3 text-right align-top">
                        <button
                          type="button"
                          onClick={() =>
                            handleRevokeSession(item.id, item.isCurrent)
                          }
                          disabled={busyId === item.id}
                          aria-label={revokeAriaLabel}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#F3C7C1] bg-[var(--color-surface)] px-3 py-1.5 text-xs font-medium text-[var(--color-fail)] transition-colors hover:bg-[var(--color-fail-surface)] disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {busyId === item.id ? "Revoking…" : "Revoke"}
                          </span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
