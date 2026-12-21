import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, BadgeCheck, CheckCircle2, KeyRound, ShieldCheck } from "lucide-react";
import { ActiveSessionsPanel } from "@/components/account/active-sessions-panel";
import { EmailChangeForm } from "@/components/account/email-change-form";
import { ResendConfirmationButton } from "@/components/auth/resend-confirmation-button";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { VerifyEmailBanner } from "@/components/auth/verify-email-banner";
import { GateSpineShell } from "@/components/workspace/gate-spine-shell";
import { RoleSwitcher } from "@/components/workspace/role-switcher";
import { getCurrentSession } from "@/server/auth-service";
import { getAccountRoleState } from "@/server/passport-service";
import {
  getPendingEmailChange,
  listActiveSessions,
} from "@/server/session-service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Profile & sessions · Kinetix",
};

export default async function ProfilePage() {
  const activeSession = await getCurrentSession();
  if (!activeSession) {
    redirect("/signin?next=/profile");
  }

  const { account, session } = activeSession;
  const [sessions, pendingEmailChange, roleState] = await Promise.all([
    listActiveSessions(account.id, session.id),
    getPendingEmailChange(account.id),
    getAccountRoleState(account.id),
  ]);

  const activeRoleLabel = account.isAdmin
    ? "Admin"
    : (account.activeRole ?? "Unassigned");

  const securityChecks = [
    {
      id: "verification-status",
      label: "Email confirmation",
      detail: account.emailVerified ? "Confirmed" : "Action required",
      done: account.emailVerified,
      href: "#verification-status",
    },
    {
      id: "marketplace-roles",
      label: account.isAdmin ? "Admin isolation" : "Profile & roles",
      detail: account.isAdmin
        ? "Isolated governance"
        : `${roleState.activeRoles.length}/2 active · ${account.identityStatus}`,
      done: account.isAdmin
        ? true
        : roleState.activeRoles.length > 0 &&
          account.identityStatus === "Approved",
      href: "#marketplace-roles",
    },
    {
      id: "active-sessions",
      label: "Active sessions",
      detail:
        sessions.length === 1
          ? "1 active session"
          : `${sessions.length} active sessions`,
      done: sessions.length === 1,
      href: "#active-sessions",
    },
    {
      id: "email-security",
      label: "Passphrase & email",
      detail: pendingEmailChange
        ? "Email change pending"
        : "15–128 char policy active",
      done: !pendingEmailChange,
      href: "#email-security",
    },
  ];

  const completedChecks = securityChecks.filter((item) => item.done).length;
  const progressPercent = Math.round(
    (completedChecks / securityChecks.length) * 100,
  );
  const firstOpenIndex = securityChecks.findIndex((item) => !item.done);
  const currentStepIndex =
    firstOpenIndex === -1 ? securityChecks.length - 1 : firstOpenIndex;

  const spineChip = !account.emailVerified
    ? { label: "Email unconfirmed", tone: "warn" as const }
    : completedChecks === securityChecks.length
      ? { label: "All checks met", tone: "ok" as const }
      : {
          label: `${securityChecks.length - completedChecks} open`,
          tone: "accent" as const,
        };

  const identityToneClass =
    account.identityStatus === "Approved"
      ? "bg-[var(--color-ok-surface)] text-[var(--color-ok)]"
      : account.identityStatus === "Rejected"
        ? "bg-[var(--color-fail-surface)] text-[var(--color-fail)]"
        : account.identityStatus === "Pending"
          ? "bg-[var(--color-warn-surface)] text-[var(--color-warn)]"
          : "bg-[#F0F1F5] text-[var(--color-slate)]";

  const serializedSessions = sessions.map((item) => ({
    id: item.id,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
    expiresAt: item.expiresAt.toISOString(),
    ipAddress: item.ipAddress,
    userAgent: item.userAgent,
    isCurrent: item.isCurrent,
  }));

  const serializedPending = pendingEmailChange
    ? {
        pendingEmail: pendingEmailChange.pendingEmail,
        expiresAt: pendingEmailChange.expiresAt.toISOString(),
      }
    : null;

  return (
    <GateSpineShell
      activeNav="profile"
      isAdmin={account.isAdmin}
      spineEyebrow={`${activeRoleLabel} · ${account.displayName}`}
      spineTitle={`Security ${completedChecks}/${securityChecks.length}`}
      spineChip={spineChip}
      steps={securityChecks}
      currentStepIndex={currentStepIndex}
      progressPercent={progressPercent}
      spineFooter={
        <div className="space-y-2.5 border-t border-[var(--color-hairline)] pt-4">
          <Link
            href="/recover"
            className="inline-flex min-h-[40px] w-full items-center justify-between gap-2 rounded-lg border border-[var(--color-accent)] bg-white px-3 py-2 text-xs font-medium text-[var(--color-accent-ink)] transition-colors hover:bg-[var(--color-accent-soft)]"
          >
            <span className="inline-flex items-center gap-1.5">
              <KeyRound className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Reset passphrase
            </span>
            <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          </Link>
          {!account.isAdmin ? (
            <Link
              href="/verification"
              className="inline-flex min-h-[40px] w-full items-center justify-between gap-2 rounded-lg border border-[var(--color-line-strong)] bg-white px-3 py-2 text-xs font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-canvas)]"
            >
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck
                  className="h-3.5 w-3.5 shrink-0 text-[var(--color-accent)]"
                  aria-hidden="true"
                />
                Identity &amp; evidence
              </span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </Link>
          ) : null}
        </div>
      }
    >
      <div className="space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--color-hairline)] pb-5">
          <div className="min-w-0">
            <h1 className="break-words text-2xl font-medium tracking-[-0.02em] text-[var(--color-ink)]">
              {account.displayName}
            </h1>
            <p className="mt-0.5 text-sm text-[var(--color-slate)]">
              Profile, active sessions, and account security · {activeRoleLabel}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/recover"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[var(--color-accent)] bg-white px-3.5 py-2 text-sm font-medium text-[var(--color-accent-ink)] transition-colors hover:bg-[var(--color-accent-soft)] md:hidden"
            >
              <KeyRound className="h-4 w-4 shrink-0" aria-hidden="true" />
              Reset passphrase
            </Link>
            <SignOutButton />
          </div>
        </header>

        {!account.emailVerified ? (
          <VerifyEmailBanner email={account.email} />
        ) : null}

        <section
          id="verification-status"
          className="rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] p-5 sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-hairline)] pb-4">
            <h2 className="text-base font-medium text-[var(--color-ink)]">
              Verification status
            </h2>
            {!account.emailVerified ? (
              <ResendConfirmationButton variant="outline" />
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-ok-surface)] px-2.5 py-1 text-xs font-medium text-[var(--color-ok)]">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Email verified
              </span>
            )}
          </div>

          <dl className="mt-4 grid grid-cols-1 gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
            <div className="flex flex-col gap-0.5 border-b border-[var(--color-hairline)] pb-2.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
              <dt className="shrink-0 text-[var(--color-muted)]">
                Primary email
              </dt>
              <dd className="min-w-0 break-all font-medium text-[var(--color-ink)] sm:break-words sm:text-right">
                {account.email}
              </dd>
            </div>
            <div className="flex flex-col gap-0.5 border-b border-[var(--color-hairline)] pb-2.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
              <dt className="shrink-0 text-[var(--color-muted)]">
                Email status
              </dt>
              <dd className="sm:text-right">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                    account.emailVerified
                      ? "bg-[var(--color-ok-surface)] text-[var(--color-ok)]"
                      : "bg-[var(--color-warn-surface)] text-[var(--color-warn)]"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 rounded-full bg-current"
                  />
                  {account.emailVerified ? "Confirmed" : "Unconfirmed"}
                </span>
              </dd>
            </div>
            <div className="flex flex-col gap-0.5 border-b border-[var(--color-hairline)] pb-2.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
              <dt className="shrink-0 text-[var(--color-muted)]">
                Identity status
              </dt>
              <dd className="sm:text-right">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${identityToneClass}`}
                >
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 rounded-full bg-current"
                  />
                  {account.identityStatus}
                </span>
              </dd>
            </div>
            <div className="flex flex-col gap-0.5 border-b border-[var(--color-hairline)] pb-2.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
              <dt className="shrink-0 text-[var(--color-muted)]">Timezone</dt>
              <dd className="min-w-0 break-words font-medium text-[var(--color-ink)] sm:text-right">
                {account.timezone}
              </dd>
            </div>
          </dl>
        </section>

        <section
          id="marketplace-roles"
          className="rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] p-5 sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-hairline)] pb-4">
            <div className="min-w-0">
              <h2 className="text-base font-medium text-[var(--color-ink)]">
                Marketplace roles
              </h2>
              <p className="mt-0.5 text-xs text-[var(--color-slate)]">
                {account.isAdmin
                  ? "Isolated Administrator accounts cannot activate or switch to marketplace roles."
                  : "Switch between your Active roles or complete onboarding to activate your second role."}
              </p>
            </div>
            {!account.isAdmin &&
            roleState.freelancerProfileStatus === "Active" ? (
              <Link
                href="/passport"
                className="inline-flex min-h-[36px] items-center gap-1.5 text-xs font-medium text-[var(--color-accent-ink)] hover:underline"
              >
                <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Open Reputation Passport
              </Link>
            ) : null}
          </div>

          {account.isAdmin ? (
            <p className="mt-4 text-sm text-[var(--color-slate)]">
              Admin governance accounts remain strictly isolated from Client and
              Freelancer profiles.
            </p>
          ) : (
            <div className="mt-4 space-y-4">
              <RoleSwitcher
                activeRole={roleState.activeRole}
                activeRoles={roleState.activeRoles}
                clientProfileStatus={roleState.clientProfileStatus}
                freelancerProfileStatus={roleState.freelancerProfileStatus}
                inactiveSecondRole={roleState.inactiveSecondRole}
              />
              <dl className="grid grid-cols-1 gap-x-8 gap-y-2 border-t border-[var(--color-hairline)] pt-3.5 text-sm sm:grid-cols-2">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-[var(--color-muted)]">Client profile</dt>
                  <dd className="font-medium text-[var(--color-ink)]">
                    {roleState.clientProfileStatus ?? "Not started"}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-[var(--color-muted)]">
                    Freelancer profile
                  </dt>
                  <dd className="font-medium text-[var(--color-ink)]">
                    {roleState.freelancerProfileStatus ?? "Not started"}
                  </dd>
                </div>
              </dl>
            </div>
          )}
        </section>

        <div id="active-sessions">
          <ActiveSessionsPanel
            initialSessions={serializedSessions}
            timezone={account.timezone}
          />
        </div>

        <div id="email-security">
          <EmailChangeForm
            currentEmail={account.email}
            initialPending={serializedPending}
            timezone={account.timezone}
          />
        </div>
      </div>
    </GateSpineShell>
  );
}
