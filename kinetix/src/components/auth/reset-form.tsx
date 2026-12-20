"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { CheckCircle2, Eye, EyeOff } from "lucide-react";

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
      setErrorMessage("Network error while resetting passphrase. Please try again.");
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
          className="flex items-start gap-3 rounded-lg bg-[var(--color-ok-surface)] p-4 text-sm text-[var(--color-ok)]"
        >
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-medium">Passphrase updated</p>
            <p className="text-[var(--color-ink)]">
              All previous sessions have been signed out and any pending email
              address changes were cancelled. Sign in with your new passphrase.
            </p>
          </div>
        </div>

        <Link
          href="/signin"
          className="inline-flex w-full items-center justify-center rounded-lg bg-[var(--color-accent)] px-4 py-2.5 text-sm font-medium text-white transition-opacity hover:opacity-90"
        >
          Sign in with new passphrase
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <label
            htmlFor="reset-password"
            className="block text-sm font-medium text-[var(--color-ink)]"
          >
            New passphrase
          </label>
          <span
            className={`text-xs ${
              newPassword.length === 0
                ? "text-[var(--color-muted)]"
                : lengthValid
                  ? "text-[var(--color-ok)]"
                  : "text-[var(--color-warn)]"
            }`}
          >
            {newPassword.length} / 15–128 chars
          </span>
        </div>

        <div className="relative">
          <input
            id="reset-password"
            name="newPassword"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            required
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Use a memorable 15–128 character passphrase"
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
        <p className="text-xs text-[var(--color-muted)]">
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
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          placeholder="Re-enter your new passphrase"
          className="w-full rounded-lg border border-[var(--color-hairline)] bg-[var(--color-surface)] px-3.5 py-2.5 text-sm text-[var(--color-ink)] placeholder:text-[var(--color-muted)]/70 focus:border-[var(--color-accent)] focus:outline-none"
        />
      </div>

      <div className="rounded-lg bg-[var(--color-accent-soft)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--color-rail)]">
        Completing this reset signs out every active session on your account and
        cancels any pending email address changes.
      </div>

      {errorMessage ? (
        <div
          role="alert"
          aria-live="polite"
          className="rounded-lg bg-[var(--color-fail-surface)] px-3.5 py-2.5 text-sm text-[var(--color-fail)]"
        >
          {errorMessage}
        </div>
      ) : null}

      <button
        type="submit"
        disabled={submitting}
        className="w-full rounded-lg bg-[var(--color-accent)] px-4 py-2.5 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {submitting ? "Updating passphrase…" : "Update passphrase"}
      </button>
    </form>
  );
}
