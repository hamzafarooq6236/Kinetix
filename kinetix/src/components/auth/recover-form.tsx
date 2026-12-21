"use client";

import { useState, type FormEvent } from "react";
import { AlertCircle, CheckCircle2 } from "lucide-react";

interface RecoverResponse {
  accepted?: boolean;
  message?: string;
  error?: {
    code?: string;
    message?: string;
  };
}

export function RecoverForm() {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submittedMessage, setSubmittedMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const trimmed = email.trim();
    if (!trimmed) {
      setErrorMessage("Enter your account email address.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/auth/recover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: trimmed }),
      });

      const payload = (await response.json()) as RecoverResponse;
      if (!response.ok) {
        setErrorMessage(
          payload.error?.message ??
            "Unable to process recovery request right now.",
        );
        return;
      }

      setSubmittedMessage(
        payload.message ??
          "If an account matches that email address, a single-use password reset link has been sent.",
      );
    } catch {
      setErrorMessage(
        "Network error while requesting recovery. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (submittedMessage) {
    return (
      <div className="space-y-4">
        <div
          role="status"
          aria-live="polite"
          className="flex items-start gap-3 rounded-lg border border-[#B9DECB] bg-[var(--color-ok-surface)] p-4 text-sm text-[var(--color-ok)]"
        >
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div className="min-w-0 space-y-1">
            <p className="font-medium">Recovery request received</p>
            <p className="text-[var(--color-ink)]">{submittedMessage}</p>
            <p className="text-xs text-[var(--color-slate)]">
              Reset links are single-use and valid for 30 minutes.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setSubmittedMessage(null);
            setEmail("");
          }}
          className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-[var(--color-accent)] bg-[var(--color-surface)] px-4 py-2 text-sm font-medium text-[var(--color-accent-ink)] transition-colors hover:bg-[var(--color-accent-soft)]"
        >
          Try a different email address
        </button>
      </div>
    );
  }

  const hasError = Boolean(errorMessage);

  return (
    <form method="post" onSubmit={handleSubmit} className="space-y-5" noValidate>
      <div className="space-y-1.5">
        <label
          htmlFor="recover-email"
          className="block text-sm font-medium text-[var(--color-ink)]"
        >
          Account email address
        </label>
        <input
          id="recover-email"
          name="email"
          type="email"
          autoComplete="email"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          required
          aria-invalid={hasError || undefined}
          aria-describedby={
            hasError ? "recover-email-hint recover-error" : "recover-email-hint"
          }
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (errorMessage) setErrorMessage(null);
          }}
          placeholder="amina@studio.pk"
          className="min-h-[44px] w-full rounded-lg border border-[var(--color-field-border)] bg-[var(--color-surface)] px-3.5 py-2.5 text-sm text-[var(--color-ink)] placeholder:text-[var(--color-muted)] transition-colors focus:border-[var(--color-accent)]"
        />
        <p id="recover-email-hint" className="text-xs text-[var(--color-muted)]">
          For your privacy, we show the same confirmation whether or not an
          account exists for this address.
        </p>
      </div>

      {errorMessage ? (
        <div
          id="recover-error"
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
        {submitting ? "Sending reset link…" : "Send passphrase reset link"}
      </button>
    </form>
  );
}
