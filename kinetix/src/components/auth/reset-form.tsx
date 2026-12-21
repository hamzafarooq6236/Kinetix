"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { AlertCircle, CheckCircle2, Eye, EyeOff, ShieldAlert } from "lucide-react";

interface ResetFormProps {
  token: string;
}

interface ResetResponse {
  reset?: boolean;
  error?: {
    code?: string;
    message?: string;
  };
}

export function ResetForm({ token }: ResetFormProps) {
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const lengthValid = newPassword.length >= 15 && newPassword.length <= 128;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (newPassword.length < 15) {
      setErrorMessage("Passphrase must be at least 15 characters long.");
      return;
    }
    if (newPassword.length > 128) {
      setErrorMessage("Passphrase must be at most 128 characters long.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMessage("Passphrases do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/auth/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, newPassword }),
      });

      const payload = (await response.json()) as ResetResponse;
      if (!response.ok) {
        setErrorMessage(
          payload.error?.message ??
            "Unable to reset passphrase with this link.",
        );
        return;
      }

      setCompleted(true);
    } catch {
      setErrorMessage(
        "Network error while resetting passphrase. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (completed) {
    return (
      <div className="space-y-5">
        <div
          role="status"
          aria-live="polite"
          className="flex items-start gap-3 rounded-lg border border-[#B9DECB] bg-[var(--color-ok-surface)] p-4 text-sm text-[var(--color-ok)]"
        >
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div className="min-w-0 space-y-1">
            <p className="font-medium">Passphrase updated</p>
            <p className="text-[var(--color-ink)]">
              All previous sessions have been signed out and any pending email
              address changes were cancelled. Sign in with your new passphrase.
            </p>
          </div>
        </div>

        <Link
          href="/signin"
          className="inline-flex min-h-[44px] w-full items-center justify-center rounded-lg bg-[var(--color-accent)] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[var(--color-accent-hover)]"
        >
          Sign in with new passphrase
        </Link>
      </div>
    );
  }

  const hasError = Boolean(errorMessage);

  return (
    <form method="post" onSubmit={handleSubmit} className="space-y-5" noValidate>
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor="reset-password"
            className="block text-sm font-medium text-[var(--color-ink)]"
          >
            New passphrase
          </label>
          <span
            aria-live="off"
            className={`text-xs font-medium tabular-nums ${
              newPassword.length === 0
                ? "text-[var(--color-muted)]"
                : lengthValid
                  ? "text-[var(--color-ok)]"
                  : "text-[var(--color-warn)]"
            }`}
          >
            {newPassword.length} / 15–128 chars
            {newPassword.length > 0
              ? lengthValid
                ? " · Ready"
                : " · Too short"
              : ""}
          </span>
        </div>

        <div className="relative">
          <input
            id="reset-password"
            name="newPassword"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            required
            minLength={15}
            maxLength={128}
            aria-invalid={hasError || undefined}
            aria-describedby={
              hasError ? "reset-password-hint reset-error" : "reset-password-hint"
            }
            value={newPassword}
            onChange={(e) => {
              setNewPassword(e.target.value);
              if (errorMessage) setErrorMessage(null);
            }}
            placeholder="Use a memorable 15–128 character passphrase"
            className="min-h-[44px] w-full rounded-lg border border-[var(--color-field-border)] bg-[var(--color-surface)] py-2.5 pr-12 pl-3.5 text-sm text-[var(--color-ink)] placeholder:text-[var(--color-muted)] transition-colors focus:border-[var(--color-accent)]"
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-pressed={showPassword}
            aria-label={showPassword ? "Hide passphrase" : "Show passphrase"}
            className="absolute inset-y-0 right-0 flex min-h-[44px] min-w-[44px] items-center justify-center rounded-r-lg text-[var(--color-muted)] transition-colors hover:text-[var(--color-ink)]"
          >
            {showPassword ? (
              <EyeOff className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Eye className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>
        <p id="reset-password-hint" className="text-xs text-[var(--color-muted)]">
          Spaces and password managers are supported. Known compromised
          passwords are rejected automatically.
        </p>
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="reset-confirm-password"
          className="block text-sm font-medium text-[var(--color-ink)]"
        >
          Confirm new passphrase
        </label>
        <input
          id="reset-confirm-password"
          name="confirmPassword"
          type={showPassword ? "text" : "password"}
          autoComplete="new-password"
          required
          aria-invalid={hasError || undefined}
          aria-describedby={hasError ? "reset-error" : undefined}
          value={confirmPassword}
          onChange={(e) => {
            setConfirmPassword(e.target.value);
            if (errorMessage) setErrorMessage(null);
          }}
          placeholder="Re-enter your new passphrase"
          className="min-h-[44px] w-full rounded-lg border border-[var(--color-field-border)] bg-[var(--color-surface)] px-3.5 py-2.5 text-sm text-[var(--color-ink)] placeholder:text-[var(--color-muted)] transition-colors focus:border-[var(--color-accent)]"
        />
      </div>

      <div className="flex items-start gap-2.5 rounded-lg border border-[#D9D4FA] bg-[var(--color-accent-soft)] px-3.5 py-3 text-xs leading-relaxed text-[var(--color-ink)]">
        <ShieldAlert
          className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-accent-ink)]"
          aria-hidden="true"
        />
        <span>
          Completing this reset signs out every active session on your account
          and cancels any pending email address changes.
        </span>
      </div>

      {errorMessage ? (
        <div
          id="reset-error"
          role="alert"
          aria-live="polite"
          className="flex items-start gap-2.5 rounded-lg border border-[#F3C7C1] bg-[var(--color-fail-surface)] px-3.5 py-2.5 text-sm text-[var(--color-fail)]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      ) : null}

      <button
        type="submit"
        disabled={submitting}
        className="min-h-[44px] w-full rounded-lg bg-[var(--color-accent)] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[var(--color-accent-hover)] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {submitting ? "Updating passphrase…" : "Update passphrase"}
      </button>
    </form>
  );
}
