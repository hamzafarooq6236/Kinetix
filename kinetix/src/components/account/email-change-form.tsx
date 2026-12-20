"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { CheckCircle2, Clock, Eye, EyeOff } from "lucide-react";

interface PendingEmailChangeProp {
  pendingEmail: string;
  expiresAt: string;
}

interface EmailChangeFormProps {
  currentEmail: string;
  initialPending: PendingEmailChangeProp | null;
  timezone: string;
}

interface EmailChangeResponse {
  requested?: boolean;
  pendingEmail?: string;
  expiresAt?: string;
  error?: {
    code?: string;
    message?: string;
  };
}

function formatExpiry(iso: string, timezone: string): string {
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

export function EmailChangeForm({
  currentEmail,
  initialPending,
  timezone,
}: EmailChangeFormProps) {
  const router = useRouter();
  const [newEmail, setNewEmail] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [pending, setPending] = useState<PendingEmailChangeProp | null>(
    initialPending,
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);
    setSubmitting(true);

    try {
      const response = await fetch("/api/account/email-change", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          newEmail: newEmail.trim(),
          currentPassword,
        }),
      });

      if (response.status === 401) {
        const payload = (await response.json()) as EmailChangeResponse;
        if (payload.error?.code === "UNAUTHORIZED") {
          router.push("/signin?next=/profile");
          router.refresh();
          return;
        }
        setErrorMessage(
          payload.error?.message ?? "Current passphrase is incorrect.",
        );
        return;
      }

      const payload = (await response.json()) as EmailChangeResponse;
      if (!response.ok) {
        setErrorMessage(
          payload.error?.message ?? "Unable to request email change.",
        );
        return;
      }

      if (payload.pendingEmail && payload.expiresAt) {
        setPending({
          pendingEmail: payload.pendingEmail,
          expiresAt: payload.expiresAt,
        });
      }
      setStatusMessage(
        `Confirmation link sent to ${payload.pendingEmail ?? newEmail.trim()}, and a security alert was sent to ${currentEmail}.`,
      );
      setNewEmail("");
      setCurrentPassword("");
      router.refresh();
    } catch {
      setErrorMessage(
        "Network error while requesting email change. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] p-6">
      <div className="border-b border-[var(--color-hairline)] pb-4">
        <h2 className="text-base font-medium text-[var(--color-rail)]">
          Change email address
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-[var(--color-muted)]">
          We send a 24-hour single-use confirmation link to your new address and
          a security alert to{" "}
          <span className="font-medium text-[var(--color-ink)]">
            {currentEmail}
          </span>
          . Your account identity and records stay intact.
        </p>
      </div>

      {pending ? (
        <div
          role="status"
          className="mt-4 flex items-start gap-2.5 rounded-lg bg-[var(--color-warn-surface)] px-3.5 py-3 text-xs leading-relaxed text-[var(--color-warn)]"
        >
          <Clock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-medium">
              Pending change to{" "}
              <span className="underline">{pending.pendingEmail}</span>
            </p>
            <p className="mt-0.5 text-[var(--color-ink)]">
              Confirm via the link sent to the new address before{" "}
              {formatExpiry(pending.expiresAt, timezone)}. Requesting another
              change replaces the previous link.
            </p>
          </div>
        </div>
      ) : null}

      {statusMessage ? (
        <div
          role="status"
          aria-live="polite"
          className="mt-4 flex items-start gap-2.5 rounded-lg bg-[var(--color-ok-surface)] px-3.5 py-2.5 text-sm text-[var(--color-ok)]"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{statusMessage}</span>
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

      <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label
              htmlFor="email-change-new"
              className="block text-sm font-medium text-[var(--color-ink)]"
            >
              New email address
            </label>
            <input
              id="email-change-new"
              name="newEmail"
              type="email"
              autoComplete="email"
              required
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="new.address@studio.pk"
              className="w-full rounded-lg border border-[var(--color-hairline)] bg-[var(--color-surface)] px-3.5 py-2.5 text-sm text-[var(--color-ink)] placeholder:text-[var(--color-muted)]/70 focus:border-[var(--color-accent)] focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="email-change-password"
              className="block text-sm font-medium text-[var(--color-ink)]"
            >
              Current passphrase
            </label>
            <div className="relative">
              <input
                id="email-change-password"
                name="currentPassword"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Confirm your current passphrase"
                className="w-full rounded-lg border border-[var(--color-hairline)] bg-[var(--color-surface)] py-2.5 pr-11 pl-3.5 text-sm text-[var(--color-ink)] placeholder:text-[var(--color-muted)]/70 focus:border-[var(--color-accent)] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide passphrase" : "Show passphrase"}
                className="absolute inset-y-0 right-0 flex items-center px-3 text-[var(--color-muted)] hover:text-[var(--color-ink)]"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-xs text-[var(--color-muted)]">
            Limited to 3 account-security links across all purposes every 15
            minutes.
          </p>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-[var(--color-accent)] px-4 py-2.5 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? "Sending confirmation…" : "Request email change"}
          </button>
        </div>
      </form>
    </section>
  );
}
