import Link from "next/link";
import { AlertCircle, CheckCircle2, Mail } from "lucide-react";
import { AuthShell } from "@/components/auth/auth-shell";
import { ResendConfirmationButton } from "@/components/auth/resend-confirmation-button";
import {
  AuthServiceError,
  confirmEmail,
  getCurrentSession,
} from "@/server/auth-service";
import { confirmEmailChange } from "@/server/session-service";

export const dynamic = "force-dynamic";

interface VerifyEmailPageProps {
  searchParams: Promise<{
    token?: string | string[];
    type?: string | string[];
  }>;
}

export default async function VerifyEmailPage({
  searchParams,
}: VerifyEmailPageProps) {
  const resolvedParams = await searchParams;
  const rawToken = Array.isArray(resolvedParams.token)
    ? resolvedParams.token[0]
    : resolvedParams.token;
  const rawType = Array.isArray(resolvedParams.type)
    ? resolvedParams.type[0]
    : resolvedParams.type;
  const isEmailChange = rawType === "email-change";

  let outcome:
    | { kind: "confirmed"; email: string; isEmailChange: boolean }
    | { kind: "error"; message: string; isEmailChange: boolean }
    | { kind: "idle" } = { kind: "idle" };

  if (rawToken && rawToken.trim().length > 0) {
    try {
      const confirmed = isEmailChange
        ? await confirmEmailChange(rawToken)
        : await confirmEmail(rawToken);
      outcome = {
        kind: "confirmed",
        email: confirmed.email,
        isEmailChange,
      };
    } catch (error) {
      if (error instanceof AuthServiceError) {
        outcome = { kind: "error", message: error.message, isEmailChange };
      } else {
        outcome = {
          kind: "error",
          message: isEmailChange
            ? "Unable to confirm this email address change right now."
            : "Unable to verify this confirmation link right now.",
          isEmailChange,
        };
      }
    }
  }

  const session = await getCurrentSession();

  return (
    <AuthShell
      title="Email confirmation"
      subtitle="Confirmation links are single-use and valid for 24 hours."
      footer={
        session ? (
          <Link
            href="/dashboard"
            className="font-medium text-[var(--color-accent)] hover:underline"
          >
            Return to dashboard
          </Link>
        ) : (
          <Link
            href="/signin"
            className="font-medium text-[var(--color-accent)] hover:underline"
          >
            Go to sign in
          </Link>
        )
      }
    >
      {outcome.kind === "confirmed" ? (
        <div className="space-y-5">
          <div
            role="status"
            className="flex items-start gap-3 rounded-lg bg-[var(--color-ok-surface)] p-4 text-[var(--color-ok)]"
          >
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <div className="text-sm leading-relaxed">
              <p className="font-medium">
                {outcome.isEmailChange
                  ? "Email address updated"
                  : "Email confirmed"}
              </p>
              <p className="mt-1 text-[var(--color-ink)]">
                <span className="font-medium">{outcome.email}</span> is now
                {outcome.isEmailChange
                  ? " your verified primary account email."
                  : " verified. You can continue directly to your Kinetix workspace."}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link
              href={
                session
                  ? outcome.isEmailChange
                    ? "/profile"
                    : "/dashboard"
                  : "/signin"
              }
              className="inline-flex items-center justify-center rounded-lg bg-[var(--color-accent)] px-4 py-2.5 text-sm font-medium text-white transition-opacity hover:opacity-90"
            >
              {session
                ? outcome.isEmailChange
                  ? "Return to profile"
                  : "Open dashboard"
                : "Sign in to continue"}
            </Link>
          </div>
        </div>
      ) : outcome.kind === "error" ? (
        <div className="space-y-5">
          <div
            role="alert"
            className="flex items-start gap-3 rounded-lg bg-[var(--color-fail-surface)] p-4 text-[var(--color-fail)]"
          >
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <div className="text-sm leading-relaxed">
              <p className="font-medium">Confirmation link could not be used</p>
              <p className="mt-1 text-[var(--color-ink)]">{outcome.message}</p>
            </div>
          </div>

          {session && !session.account.emailVerified ? (
            <div className="space-y-3 border-t border-[var(--color-hairline)] pt-4">
              <p className="text-sm text-[var(--color-muted)]">
                Signed in as{" "}
                <span className="font-medium text-[var(--color-ink)]">
                  {session.account.email}
                </span>
                . Request a new 24-hour confirmation link below:
              </p>
              <ResendConfirmationButton variant="primary" />
            </div>
          ) : (
            <p className="text-sm text-[var(--color-muted)]">
              Sign in to your account to request a fresh confirmation email from
              your dashboard.
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          <div className="flex items-start gap-3 rounded-lg bg-[var(--color-accent-soft)] p-4 text-[var(--color-rail)]">
            <Mail className="mt-0.5 h-5 w-5 shrink-0 text-[var(--color-accent)]" aria-hidden="true" />
            <div className="text-sm leading-relaxed">
              <p className="font-medium">Check your inbox for your confirmation link</p>
              <p className="mt-1 text-[var(--color-muted)]">
                Open the link in your Kinetix email to verify your address.
                Requesting a new link automatically cancels earlier unused
                links.
              </p>
            </div>
          </div>

          {session ? (
            session.account.emailVerified ? (
              <p className="text-sm text-[var(--color-ok)]">
                Your email ({session.account.email}) is already confirmed.
              </p>
            ) : (
              <div className="space-y-3 border-t border-[var(--color-hairline)] pt-4">
                <p className="text-sm text-[var(--color-muted)]">
                  Need another link for{" "}
                  <span className="font-medium text-[var(--color-ink)]">
                    {session.account.email}
                  </span>
                  ?
                </p>
                <ResendConfirmationButton variant="primary" />
              </div>
            )
          ) : (
            <div className="flex flex-wrap gap-3">
              <Link
                href="/signin"
                className="inline-flex items-center justify-center rounded-lg bg-[var(--color-accent)] px-4 py-2.5 text-sm font-medium text-white transition-opacity hover:opacity-90"
              >
                Sign in to resend
              </Link>
            </div>
          )}
        </div>
      )}
    </AuthShell>
  );
}
