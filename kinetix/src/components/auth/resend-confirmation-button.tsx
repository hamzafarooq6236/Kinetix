"use client";

import { useState } from "react";
import { AlertCircle, CheckCircle2 } from "lucide-react";

interface ResendConfirmationButtonProps {
  variant?: "primary" | "outline";
}

export function ResendConfirmationButton({
  variant = "outline",
}: ResendConfirmationButtonProps) {
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: "ok" | "fail";
    text: string;
  } | null>(null);

  async function handleResend() {
    setSending(true);
    setFeedback(null);
    try {
      const response = await fetch("/api/auth/resend-confirmation", {
        method: "POST",
      });
      const payload = (await response.json()) as {
        alreadyVerified?: boolean;
        sent?: boolean;
        error?: { message?: string };
      };

      if (!response.ok) {
        setFeedback({
          tone: "fail",
          text:
            payload.error?.message ??
            "Could not send confirmation link right now.",
        });
        return;
      }

      if (payload.alreadyVerified) {
        setFeedback({
          tone: "ok",
          text: "Your email address is already confirmed.",
        });
        return;
      }

      setFeedback({
        tone: "ok",
        text: "A fresh confirmation link has been sent. Earlier links are now inactive.",
      });
    } catch {
      setFeedback({
        tone: "fail",
        text: "Network error while requesting a new link.",
      });
    } finally {
      setSending(false);
    }
  }

  const buttonClasses =
    variant === "primary"
      ? "inline-flex min-h-[44px] items-center justify-center rounded-lg bg-[var(--color-accent)] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[var(--color-accent-hover)] disabled:cursor-not-allowed disabled:opacity-60"
      : "inline-flex min-h-[44px] items-center justify-center rounded-lg border border-[var(--color-accent)] bg-[var(--color-surface)] px-3.5 py-2 text-sm font-medium text-[var(--color-accent-ink)] transition-colors hover:bg-[var(--color-accent-soft)] disabled:cursor-not-allowed disabled:opacity-60";

  return (
    <div className="flex flex-col items-start gap-2">
      <button
        type="button"
        onClick={handleResend}
        disabled={sending}
        className={buttonClasses}
      >
        {sending ? "Sending link…" : "Resend confirmation email"}
      </button>
      {feedback ? (
        <p
          role={feedback.tone === "fail" ? "alert" : "status"}
          aria-live="polite"
          className={`flex items-start gap-1.5 text-xs ${
            feedback.tone === "ok"
              ? "text-[var(--color-ok)]"
              : "text-[var(--color-fail)]"
          }`}
        >
          {feedback.tone === "ok" ? (
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          )}
          <span>{feedback.text}</span>
        </p>
      ) : null}
    </div>
  );
}
