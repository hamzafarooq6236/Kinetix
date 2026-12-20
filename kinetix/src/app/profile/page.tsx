import Link from "next/link";
import { redirect } from "next/navigation";
import {
  Activity,
  BadgeCheck,
  CheckCircle2,
  LayoutDashboard,
  ShieldCheck,
  UserCog,
} from "lucide-react";
import { ActiveSessionsPanel } from "@/components/account/active-sessions-panel";
import { EmailChangeForm } from "@/components/account/email-change-form";
import { ResendConfirmationButton } from "@/components/auth/resend-confirmation-button";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { VerifyEmailBanner } from "@/components/auth/verify-email-banner";
import { RoleSwitcher } from "@/components/workspace/role-switcher";
import { getCurrentSession } from "@/server/auth-service";
import { getAccountRoleState } from "@/server/passport-service";
import {
  getPendingEmailChange,
  listActiveSessions,
} from "@/server/session-service";

export const dynamic = "force-dynamic";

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
      label: "Email confirmation",
      detail: account.emailVerified ? "Confirmed" : "Action required",
      done: account.emailVerified,
    },
    {
      label: "Passphrase protection",
      detail: "15–128 char policy active",
      done: true,
    },
    {
      label: "Active sessions",
      detail:
        sessions.length === 1
          ? "1 active session"
          : `${sessions.length} active sessions`,
      done: sessions.length === 1,
    },
    {
      label: "Identity status",
      detail: account.identityStatus,
      done: account.identityStatus === "Approved",
    },
  ];

  const completedChecks = securityChecks.filter((item) => item.done).length;
  const progressPercent = Math.round(
    (completedChecks / securityChecks.length) * 100,
  );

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
    <div className="flex min-h-screen flex-col bg-[var(--color-canvas)] text-[var(--color-ink)] md:flex-row">
      <aside
        aria-label="Primary navigation"
        className="order-last flex shrink-0 items-center justify-around bg-[var(--color-rail)] px-3 py-2.5 text-[var(--color-rail-muted)] md:order-first md:w-[76px] md:flex-col md:justify-between md:px-2 md:py-5"
      >
        <div className="flex items-center gap-4 md:flex-col md:gap-5">
          <Link
            href="/"
            aria-label="Kinetix home"
            className="hidden h-9 w-9 items-center justify-center rounded-lg bg-white/10 text-xs font-medium tracking-widest text-white md:flex"
          >
            KX
          </Link>

          <Link
            href="/dashboard"
            className="flex flex-col items-center gap-1 rounded-lg px-2.5 py-2 text-[11px] transition-colors hover:bg-white/10 hover:text-white"
          >
            <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
            <span>Home</span>
          </Link>

          <Link
            href="/profile"
            aria-current="page"
            className="flex flex-col items-center gap-1 rounded-lg bg-white/14 px-2.5 py-2 text-[11px] font-medium text-white"
          >
            <UserCog className="h-4 w-4" aria-hidden="true" />
            <span>Profile</span>
          </Link>

          <Link
            href="/verification"
            className="flex flex-col items-center gap-1 rounded-lg px-2.5 py-2 text-[11px] transition-colors hover:bg-white/10 hover:text-white"
          >
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            <span>Verify</span>
          </Link>

          {!account.isAdmin ? (
            <Link
              href="/passport"
              className="flex flex-col items-center gap-1 rounded-lg px-2.5 py-2 text-[11px] transition-colors hover:bg-white/10 hover:text-white"
            >
              <BadgeCheck className="h-4 w-4" aria-hidden="true" />
              <span>Passport</span>
            </Link>
          ) : null}

          <Link
            href="/health"
            className="flex flex-col items-center gap-1 rounded-lg px-2.5 py-2 text-[11px] transition-colors hover:bg-white/10 hover:text-white"
          >
            <Activity className="h-4 w-4" aria-hidden="true" />
            <span>Health</span>
          </Link>
        </div>

        <div className="hidden md:block">
          <SignOutButton compact />
        </div>
      </aside>

      <aside
        aria-label="Account security status"
        className="w-full shrink-0 border-b border-[var(--color-hairline)] bg-[var(--color-surface)] p-5 md:w-[268px] md:border-r md:border-b-0 md:p-6"
      >
        <div className="flex items-baseline justify-between">
          <h2 className="text-sm font-medium text-[var(--color-rail)]">
            Security {completedChecks}/{securityChecks.length}
          </h2>
          <span className="text-xs text-[var(--color-muted)]">
            {activeRoleLabel}
          </span>
        </div>

        <div
          aria-hidden="true"
          className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[var(--color-track)] md:hidden"
        >
          <div
            className="h-full rounded-full"
            style={{
              width: `${progressPercent}%`,
              backgroundImage:
                "linear-gradient(90deg, #7fd8d0 0%, #c9b8f0 55%, #5b4fd6 100%)",
            }}
          />
        </div>

        <ol className="relative mt-5 hidden space-y-3 md:block">
          <span
            aria-hidden="true"
            className="absolute top-3 bottom-3 left-[7px] w-[3px] rounded-full bg-[var(--color-track)]"
          />
          <span
            aria-hidden="true"
            className="absolute top-3 left-[7px] w-[3px] rounded-full"
            style={{
              height: `calc(${progressPercent}% - 12px)`,
              backgroundImage:
                "linear-gradient(180deg, #7fd8d0 0%, #c9b8f0 55%, #5b4fd6 100%)",
            }}
          />
          {securityChecks.map((check, index) => {
            const isCurrent =
              !check.done &&
              securityChecks.slice(0, index).every((prev) => prev.done);
            return (
              <li
                key={check.label}
                className={`relative flex items-start gap-3 rounded-lg py-2 pr-2.5 pl-6 ${
                  isCurrent ? "bg-[var(--color-accent-soft)]" : ""
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`absolute top-3 left-[2px] h-3.5 w-3.5 rounded-full border-2 ${
                    check.done
                      ? "border-[var(--color-accent)] bg-[var(--color-accent)]"
                      : "border-[#d7d9e3] bg-white"
                  }`}
                />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[var(--color-ink)]">
                    {check.label}
                  </p>
                  <p className="text-xs text-[var(--color-muted)]">
                    {check.detail}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>

        <div className="mt-6 border-t border-[var(--color-hairline)] pt-4">
          <Link
            href="/recover"
            className="text-xs font-medium text-[var(--color-accent)] hover:underline"
          >
            Reset passphrase via email
          </Link>
        </div>
      </aside>

      <main className="flex-1 px-5 py-6 sm:px-8 sm:py-8">
        <div className="mx-auto max-w-4xl space-y-6">
          <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--color-hairline)] pb-5">
            <div>
              <p className="text-xs font-medium tracking-[0.14em] text-[var(--color-accent)] uppercase">
                Account &amp; Security
              </p>
              <h1 className="mt-1 text-2xl font-medium tracking-tight text-[var(--color-rail)]">
                {account.displayName}
              </h1>
            </div>
            <SignOutButton />
          </header>

          {!account.emailVerified ? (
            <VerifyEmailBanner email={account.email} />
          ) : null}

          <section className="rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-hairline)] pb-4">
              <h2 className="text-base font-medium text-[var(--color-rail)]">
                Verification status
              </h2>
              {!account.emailVerified ? (
                <ResendConfirmationButton variant="outline" />
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-ok-surface)] px-2.5 py-1 text-xs font-medium text-[var(--color-ok)]">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Email verified
                </span>
              )}
            </div>

            <dl className="mt-4 grid grid-cols-1 gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
              <div className="flex items-center justify-between border-b border-[var(--color-hairline)] pb-2.5">
                <dt className="text-[var(--color-muted)]">Primary email</dt>
                <dd className="font-medium text-[var(--color-ink)]">
                  {account.email}
                </dd>
              </div>
              <div className="flex items-center justify-between border-b border-[var(--color-hairline)] pb-2.5">
                <dt className="text-[var(--color-muted)]">Email status</dt>
                <dd
                  className={`font-medium ${
                    account.emailVerified
                      ? "text-[var(--color-ok)]"
                      : "text-[var(--color-warn)]"
                  }`}
                >
                  {account.emailVerified ? "Confirmed" : "Unconfirmed"}
                </dd>
              </div>
              <div className="flex items-center justify-between border-b border-[var(--color-hairline)] pb-2.5">
                <dt className="text-[var(--color-muted)]">Identity status</dt>
                <dd className="font-medium text-[var(--color-ink)]">
                  {account.identityStatus}
                </dd>
              </div>
              <div className="flex items-center justify-between border-b border-[var(--color-hairline)] pb-2.5">
                <dt className="text-[var(--color-muted)]">Timezone</dt>
                <dd className="font-medium text-[var(--color-ink)]">
                  {account.timezone}
                </dd>
              </div>
            </dl>
          </section>

          <section className="rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-hairline)] pb-4">
              <div>
                <h2 className="text-base font-medium text-[var(--color-rail)]">
                  Marketplace roles
                </h2>
                <p className="mt-0.5 text-xs text-[var(--color-muted)]">
                  {account.isAdmin
                    ? "Isolated Administrator accounts cannot activate or switch to marketplace roles."
                    : "Switch between your Active roles or complete onboarding to activate your second role."}
                </p>
              </div>
              {!account.isAdmin && roleState.freelancerProfileStatus === "Active" ? (
                <Link
                  href="/passport"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-accent)] hover:underline"
                >
                  <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Open Reputation Passport
                </Link>
              ) : null}
            </div>

            {account.isAdmin ? (
              <p className="mt-4 text-sm text-[var(--color-muted)]">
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
                  <div className="flex items-center justify-between">
                    <dt className="text-[var(--color-muted)]">Client profile</dt>
                    <dd className="font-medium text-[var(--color-ink)]">
                      {roleState.clientProfileStatus ?? "Not started"}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-[var(--color-muted)]">Freelancer profile</dt>
                    <dd className="font-medium text-[var(--color-ink)]">
                      {roleState.freelancerProfileStatus ?? "Not started"}
                    </dd>
                  </div>
                </dl>
              </div>
            )}
          </section>

          <ActiveSessionsPanel
            initialSessions={serializedSessions}
            timezone={account.timezone}
          />

          <EmailChangeForm
            currentEmail={account.email}
            initialPending={serializedPending}
            timezone={account.timezone}
          />
        </div>
      </main>
    </div>
  );
}
