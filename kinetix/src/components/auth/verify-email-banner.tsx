import { MailWarning } from "lucide-react";
import { ResendConfirmationButton } from "./resend-confirmation-button";

interface VerifyEmailBannerProps {
  email: string;
}

export function VerifyEmailBanner({ email }: VerifyEmailBannerProps) {
  return (
    <section
      aria-label="Email verification required"
      className="flex flex-col justify-between gap-4 rounded-xl border border-[#F0D9A6] bg-[var(--color-warn-surface)] p-4 sm:flex-row sm:items-center sm:p-5"
    >
      <div className="flex min-w-0 items-start gap-3">
        <MailWarning
          className="mt-0.5 h-5 w-5 shrink-0 text-[var(--color-warn)]"
          aria-hidden="true"
        />
        <div className="min-w-0">
          <p className="text-sm font-medium text-[var(--color-warn)]">
            Verify your email
          </p>
          <p className="mt-0.5 text-sm leading-relaxed text-[var(--color-ink)]">
            Confirm <span className="break-words font-medium">{email}</span> via
            the 24-hour link in your inbox to unlock project publication and
            matching eligibility.
          </p>
        </div>
      </div>

      <div className="shrink-0">
        <ResendConfirmationButton variant="outline" />
      </div>
    </section>
  );
}
