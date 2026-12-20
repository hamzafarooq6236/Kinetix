import Link from "next/link";
import { redirect } from "next/navigation";
import {
  Activity,
  CheckCircle2,
  FolderKanban,
  LayoutDashboard,
  ShieldCheck,
  UserCog,
} from "lucide-react";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { VerifyEmailBanner } from "@/components/auth/verify-email-banner";
import { getCurrentSession } from "@/server/auth-service";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const activeSession = await getCurrentSession();
  if (!activeSession) {
    redirect("/signin");
  }
  if (activeSession.account.isAdmin) {
    redirect("/admin/queue");
  }

  const { account } = activeSession;
  const activeRoleLabel = account.isAdmin
    ? "Admin"
    : (account.activeRole ?? "Unassigned");
  const activeProfileStatus =
    account.activeRole === "Client"
      ? account.clientProfileStatus
      : account.activeRole === "Freelancer"
        ? account.freelancerProfileStatus
        : null;

  const setupSteps = [
    {
      label: "Account registered",
      detail: `${activeRoleLabel} workspace created`,
      done: true,
    },
    {
      label: "Email confirmation",
      detail: account.emailVerified ? "Verified" : "Action required",
      done: account.emailVerified,
    },
    {
      label: "Role profile details",
      detail:
        activeProfileStatus === "Active"
          ? "Active"
          : "Pending setup",
      done: activeProfileStatus === "Active",
    },
    {
      label: "Identity verification",
      detail:
        account.identityStatus === "Approved"
          ? "Approved"
          : "Optional during setup",
      done: account.identityStatus === "Approved",
    },
  ];

  const completedSteps = setupSteps.filter((step) => step.done).length;
  const progressPercent = Math.round((completedSteps / setupSteps.length) * 100);

  return (
    <div className="flex min-h-screen flex-col bg-[var(--color-canvas)] text-[var(--color-ink)] md:flex-row">
      {/* Left navigation rail (bottom bar on narrow screens) */}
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
            aria-current="page"
            className="flex flex-col items-center gap-1 rounded-lg bg-white/14 px-2.5 py-2 text-[11px] font-medium text-white"
          >
            <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
            <span>Home</span>
          </Link>

          <Link
            href="/profile"
            className="flex flex-col items-center gap-1 rounded-lg px-2.5 py-2 text-[11px] transition-colors hover:bg-white/10 hover:text-white"
          >
            <UserCog className="h-4 w-4" aria-hidden="true" />
            <span>Profile</span>
          </Link>

          <Link
            href="/verify-email"
            className="flex flex-col items-center gap-1 rounded-lg px-2.5 py-2 text-[11px] transition-colors hover:bg-white/10 hover:text-white"
          >
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            <span>Verify</span>
          </Link>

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

      {/* Setup readiness column */}
      <aside
        aria-label="Account setup progress"
        className="w-full shrink-0 border-b border-[var(--color-hairline)] bg-[var(--color-surface)] p-5 md:w-[268px] md:border-r md:border-b-0 md:p-6"
      >
        <div className="flex items-baseline justify-between">
          <h2 className="text-sm font-medium text-[var(--color-rail)]">
            Setup {completedSteps}/{setupSteps.length}
          </h2>
          <span className="text-xs text-[var(--color-muted)]">
            {activeRoleLabel}
          </span>
        </div>

        {/* Mobile horizontal progress meter */}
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

        {/* Desktop vertical step list with continuous progress line */}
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
          {setupSteps.map((step, index) => {
            const isCurrent =
              !step.done &&
              setupSteps.slice(0, index).every((prev) => prev.done);
            return (
              <li
                key={step.label}
                className={`relative flex items-start gap-3 rounded-lg py-2 pr-2.5 pl-6 ${
                  isCurrent ? "bg-[var(--color-accent-soft)]" : ""
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`absolute top-3 left-[2px] h-3.5 w-3.5 rounded-full border-2 ${
                    step.done
                      ? "border-[var(--color-accent)] bg-[var(--color-accent)]"
                      : "border-[#d7d9e3] bg-white"
                  }`}
                />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[var(--color-ink)]">
                    {step.label}
                  </p>
                  <p className="text-xs text-[var(--color-muted)]">
                    {step.detail}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      </aside>

      {/* Main work area */}
      <main className="flex-1 px-5 py-6 sm:px-8 sm:py-8">
        <div className="mx-auto max-w-4xl space-y-6">
          <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--color-hairline)] pb-5">
            <div>
              <p className="text-xs font-medium tracking-[0.14em] text-[var(--color-accent)] uppercase">
                {activeRoleLabel} Workspace
              </p>
              <h1 className="mt-1 text-2xl font-medium tracking-tight text-[var(--color-rail)]">
                Welcome, {account.displayName}
              </h1>
            </div>
            <SignOutButton />
          </header>

          {!account.emailVerified ? (
            <VerifyEmailBanner email={account.email} />
          ) : (
            <section className="flex items-center gap-3 rounded-xl border border-[#b9decb] bg-[var(--color-ok-surface)] px-4 py-3.5 text-sm text-[var(--color-ok)]">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Email confirmed ({account.email}). Your account is ready for
                profile activation and marketplace workflows.
              </span>
            </section>
          )}

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <section className="rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] p-6">
              <h2 className="text-base font-medium text-[var(--color-rail)]">
                Account status
              </h2>
              <dl className="mt-4 space-y-3 text-sm">
                <div className="flex items-center justify-between border-b border-[var(--color-hairline)] pb-2.5">
                  <dt className="text-[var(--color-muted)]">Email</dt>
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
                  <dt className="text-[var(--color-muted)]">Active role</dt>
                  <dd className="font-medium text-[var(--color-ink)]">
                    {activeRoleLabel}
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-[var(--color-muted)]">Profile setup</dt>
                  <dd className="font-medium text-[var(--color-ink)]">
                    {activeProfileStatus ?? "Not applicable"}
                  </dd>
                </div>
              </dl>
            </section>

            <section className="rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] p-6">
              <div className="flex items-center gap-2 text-[var(--color-rail)]">
                <FolderKanban className="h-4 w-4 text-[var(--color-accent)]" aria-hidden="true" />
                <h2 className="text-base font-medium">Next gate</h2>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-[var(--color-muted)]">
                {!account.emailVerified
                  ? "Confirm your email address first so Kinetix can unlock project publication, talent matching eligibility, and account recovery."
                  : activeProfileStatus !== "Active"
                    ? "Your email is confirmed. Complete your role profile setup next to activate full marketplace access."
                    : "Your email and role profile are active and ready for projects and matching."}
              </p>
              <div className="mt-5 flex flex-wrap gap-3">
                <Link
                  href="/profile"
                  className="inline-flex items-center rounded-lg bg-[var(--color-accent)] px-3.5 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90"
                >
                  Profile &amp; active sessions
                </Link>
                <Link
                  href="/verify-email"
                  className="inline-flex items-center rounded-lg border border-[var(--color-hairline)] bg-[var(--color-surface)] px-3.5 py-2 text-sm font-medium text-[var(--color-ink)] hover:bg-[var(--color-canvas)]"
                >
                  Email confirmation status
                </Link>
              </div>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
