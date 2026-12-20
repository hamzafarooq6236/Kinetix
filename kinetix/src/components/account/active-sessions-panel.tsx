"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Laptop, LogOut, Trash2 } from "lucide-react";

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
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: timezone,
      timeZoneName: "short",
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat("en-GB", {
      dateStyle: "medium",
      timeStyle: "short",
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
      setErrorMessage("Network error while revoking session. Please try again.");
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
    <section className="rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] p-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--color-hairline)] pb-4">
        <div>
          <h2 className="text-base font-medium text-[var(--color-rail)]">
            Active sessions ({sessions.length})
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[var(--color-muted)]">
            Sessions expire after 30 idle minutes or 24 hours maximum. Revoking
            a session terminates access immediately.
          </p>
        </div>

        <button
          type="button"
          onClick={handleRevokeOthers}
          disabled={revokingOthers || otherSessionCount === 0}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-hairline)] bg-[var(--color-surface)] px-3 py-2 text-xs font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-canvas)] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          {revokingOthers
            ? "Revoking…"
            : `Revoke other sessions (${otherSessionCount})`}
        </button>
      </div>

      {statusMessage ? (
        <div
          role="status"
          aria-live="polite"
          className="mt-4 rounded-lg bg-[var(--color-ok-surface)] px-3.5 py-2.5 text-sm text-[var(--color-ok)]"
        >
          {statusMessage}
        </div>
      ) : null}

      {errorMessage ? (
        <div
          role="alert"
          aria-live="polite"
          className="mt-4 rounded-lg bg-[var(--color-fail-surface)] px-3.5 py-2.5 text-sm text-[var(--color-fail)]"
        >
          {errorMessage}
        </div>
      ) : null}

      {sessions.length === 0 ? (
        <p className="mt-4 text-sm text-[var(--color-muted)]">
          No active sessions found.
        </p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[540px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--color-hairline)] text-xs font-medium text-[var(--color-muted)]">
                <th className="py-2.5 pr-4 font-medium">Device &amp; status</th>
                <th className="py-2.5 pr-4 font-medium">IP address</th>
                <th className="py-2.5 pr-4 font-medium">Started</th>
                <th className="py-2.5 pr-4 font-medium">Idle expiry</th>
                <th className="py-2.5 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-hairline)]">
              {sessions.map((item) => (
                <tr
                  key={item.id}
                  className={
                    item.isCurrent ? "bg-[var(--color-accent-soft)]/50" : ""
                  }
                >
                  <td className="py-3 pr-4">
                    <div className="flex items-start gap-2.5">
                      <Laptop
                        className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-accent)]"
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <p className="font-medium text-[var(--color-ink)]">
                          {summarizeDevice(item.userAgent)}
                        </p>
                        {item.isCurrent ? (
                          <span className="mt-1 inline-flex rounded bg-[var(--color-accent-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--color-rail)]">
                            Current session
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </td>
                  <td className="py-3 pr-4 text-xs text-[var(--color-muted)]">
                    {item.ipAddress ?? "Recorded at sign-in"}
                  </td>
                  <td className="py-3 pr-4 text-xs text-[var(--color-muted)]">
                    {formatInTimezone(item.createdAt, timezone)}
                  </td>
                  <td className="py-3 pr-4 text-xs text-[var(--color-muted)]">
                    {formatInTimezone(item.expiresAt, timezone)}
                  </td>
                  <td className="py-3 text-right">
                    <button
                      type="button"
                      onClick={() =>
                        handleRevokeSession(item.id, item.isCurrent)
                      }
                      disabled={busyId === item.id}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--color-hairline)] bg-[var(--color-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--color-fail)] transition-colors hover:bg-[var(--color-fail-surface)] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      {busyId === item.id ? "Revoking…" : "Revoke"}
                    </button>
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
