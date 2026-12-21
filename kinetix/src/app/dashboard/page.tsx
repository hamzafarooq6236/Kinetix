import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  Coins,
  FolderKanban,
  Lock,
  Sparkles,
  UserCog,
} from "lucide-react";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { VerifyEmailBanner } from "@/components/auth/verify-email-banner";
import { GateSpineShell } from "@/components/workspace/gate-spine-shell";
import { RoleSwitcher } from "@/components/workspace/role-switcher";
import { getCurrentSession } from "@/server/auth-service";
import { getDashboardGateState } from "@/server/onboarding-service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Dashboard · Kinetix",
};

function initialsFromName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "KX";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

function formatActivityDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-PK", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export default async function DashboardPage() {
  const activeSession = await getCurrentSession();
  if (!activeSession) {
    redirect("/signin");
  }
  if (activeSession.account.isAdmin) {
    redirect("/admin/queue");
  }

  const gateState = await getDashboardGateState(activeSession.account.id);
  const {
    account,
    activeMarketplaceRole,
    activeRoles,
    clientProfileStatus,
    freelancerProfileStatus,
    inactiveSecondRole,
    roleStatus,
    progress,
    creditBalance,
    prdGate,
    matchingGate,
    lockedReasons,
    activity,
  } = gateState;

  const activeRoleLabel = account.isAdmin
    ? "Admin"
    : (activeMarketplaceRole ?? "Member");

  const progressPercent = Math.round(
    (progress.completedSteps / progress.totalSteps) * 100,
  );
  const firstOpenIndex = progress.steps.findIndex((step) => !step.done);
  const currentStepIndex =
    firstOpenIndex === -1 ? progress.steps.length - 1 : firstOpenIndex;

  const isClient = activeMarketplaceRole === "Client";
  const isFreelancer = activeMarketplaceRole === "Freelancer";

  const spineChip = account.isAdmin
    ? { label: "Admin access", tone: "accent" as const }
    : isClient
      ? prdGate.allowed
        ? { label: "Ready to scope", tone: "ok" as const }
        : { label: "Drafting locked", tone: "warn" as const }
      : matchingGate.allowed
        ? { label: "Matching active", tone: "ok" as const }
        : { label: "Matching locked", tone: "warn" as const };

  const identityToneClass =
    account.identityStatus === "Approved"
      ? "bg-[var(--color-ok-surface)] text-[var(--color-ok)]"
      : account.identityStatus === "Rejected"
        ? "bg-[var(--color-fail-surface)] text-[var(--color-fail)]"
        : account.identityStatus === "Pending"
          ? "bg-[var(--color-warn-surface)] text-[var(--color-warn)]"
          : "bg-[#F0F1F5] text-[var(--color-slate)]";

  return (
    <GateSpineShell
      activeNav="home"
      spineEyebrow={`${activeRoleLabel} · ${account.displayName}`}
      spineTitle={
        account.isAdmin
          ? "Admin workspace"
          : `Setup ${progress.completedSteps}/${progress.totalSteps}`
      }
      spineChip={spineChip}
      steps={progress.steps.map((step) => ({
        id: step.id,
        label: `${step.stepNumber}. ${step.label}`,
        detail: step.detail,
        done: step.done,
      }))}
      currentStepIndex={currentStepIndex}
      progressPercent={account.isAdmin ? 100 : progressPercent}
      spineFooter={
        !account.isAdmin ? (
          <div className="space-y-4 border-t border-[var(--color-hairline)] pt-4">
            <RoleSwitcher
              compact
              activeRole={activeMarketplaceRole}
              activeRoles={activeRoles}
              clientProfileStatus={clientProfileStatus}
              freelancerProfileStatus={freelancerProfileStatus}
              inactiveSecondRole={inactiveSecondRole}
            />
            <div className="space-y-3 border-t border-[var(--color-hairline)] pt-4">
              <p className="text-xs leading-relaxed text-[var(--color-slate)]">
                {isClient
                  ? prdGate.allowed
                    ? "Client setup and email confirmation are complete. ScopeScribe PRD drafting is unlocked."
                    : "PRD drafting stays locked until Client setup and email confirmation are complete. Everything else is open."
                  : matchingGate.allowed
                    ? "Your Freelancer profile is active and eligible for 5-axis talent matching."
                    : "Matching stays paused until Freelancer setup, email confirmation, and availability are ready."}
              </p>
              <Link
                href={
                  activeMarketplaceRole
                    ? `/onboarding?role=${activeMarketplaceRole}`
                    : "/onboarding"
                }
                className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-lg bg-[var(--color-accent)] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[var(--color-accent-hover)]"
              >
                {roleStatus === "Active"
                  ? "Update profile setup"
                  : "Continue setup"}
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        ) : null
      }
    >
      <div className="space-y-6">
        {!account.emailVerified ? (
          <VerifyEmailBanner email={account.email} />
        ) : (
          <div
            role="status"
            className="flex items-start gap-3 rounded-xl border border-[#B9DECB] bg-[var(--color-ok-surface)] px-4 py-3 text-sm text-[var(--color-ok)]"
          >
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
            <span className="min-w-0 break-words">
              Email confirmed ({account.email}). Verification requirement is
              satisfied.
            </span>
          </div>
        )}

        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--color-hairline)] pb-5">
          <div className="flex min-w-0 items-center gap-3.5">
            {account.avatarUrl ? (
              <Image
                src={account.avatarUrl}
                alt={`${account.displayName} avatar`}
                width={44}
                height={44}
                unoptimized
                className="h-11 w-11 shrink-0 rounded-full border border-[var(--color-hairline)] object-cover"
              />
            ) : (
              <div
                aria-hidden="true"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--color-accent-soft)] text-sm font-medium text-[var(--color-accent-ink)]"
              >
                {initialsFromName(account.displayName)}
              </div>
            )}
            <div className="min-w-0">
              <h1 className="break-words text-2xl font-medium tracking-[-0.02em] text-[var(--color-ink)]">
                Welcome, {account.displayName}
              </h1>
              <p className="mt-0.5 text-sm text-[var(--color-slate)]">
                {activeRoleLabel} workspace
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {freelancerProfileStatus === "Active" ? (
              <Link
                href="/passport"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[var(--color-accent)] bg-[var(--color-accent-soft)] px-3.5 py-2 text-xs font-medium text-[var(--color-accent-ink)] transition-colors hover:bg-[#E4E0FC]"
              >
                <BadgeCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Reputation Passport</span>
              </Link>
            ) : null}
            {isFreelancer ? (
              <div className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[var(--color-hairline)] bg-[var(--color-surface)] px-3.5 py-2 text-xs font-medium text-[var(--color-ink)] tabular-nums">
                <Coins
                  className="h-4 w-4 shrink-0 text-[var(--color-accent)]"
                  aria-hidden="true"
                />
                <span>{creditBalance} / 20 credits</span>
              </div>
            ) : null}
            <SignOutButton />
          </div>
        </header>

        <div className="md:hidden">
          <RoleSwitcher
            activeRole={activeMarketplaceRole}
            activeRoles={activeRoles}
            clientProfileStatus={clientProfileStatus}
            freelancerProfileStatus={freelancerProfileStatus}
            inactiveSecondRole={inactiveSecondRole}
          />
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.5fr_1fr]">
          {/* Primary role action & soft-gate status plate */}
          <section className="min-w-0 rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] p-5 sm:p-6">
            {isClient ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <FolderKanban
                      className="h-4 w-4 shrink-0 text-[var(--color-accent)]"
                      aria-hidden="true"
                    />
                    <h2 className="text-base font-medium text-[var(--color-ink)]">
                      Projects
                    </h2>
                  </div>

                  {prdGate.allowed ? (
                    <Link
                      href="/projects"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-accent)] px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-[var(--color-accent-hover)]"
                    >
                      <Sparkles className="h-4 w-4" aria-hidden="true" />
                      Draft PRD
                    </Link>
                  ) : (
                    <button
                      type="button"
                      disabled
                      aria-disabled="true"
                      title={prdGate.message}
                      className="inline-flex min-h-[40px] cursor-not-allowed items-center gap-1.5 rounded-lg border border-[var(--color-line-strong)] bg-[#F0F1F5] px-3.5 py-2 text-sm font-medium text-[var(--color-slate)]"
                    >
                      <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                      Draft PRD
                    </button>
                  )}
                </div>

                {prdGate.allowed ? (
                  <div className="mt-4 space-y-3 border-t border-[var(--color-hairline)] pt-4">
                    <p className="text-sm font-medium text-[var(--color-ok)] tabular-nums">
                      All Client setup gates satisfied ({progress.completedSteps}
                      /{progress.totalSteps})
                    </p>
                    <p className="max-w-[65ch] text-sm leading-relaxed text-[var(--color-slate)]">
                      Your email is verified and your Client profile is active.
                      ScopeScribe PRD authoring and publication checks are
                      unlocked for your account.
                    </p>
                    <div className="pt-1">
                      <Link
                        href="/onboarding?role=Client"
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[var(--color-accent)] bg-white px-3.5 py-2 text-sm font-medium text-[var(--color-accent-ink)] transition-colors hover:bg-[var(--color-accent-soft)]"
                      >
                        Update Client profile
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 space-y-3 rounded-lg border border-dashed border-[var(--color-line-strong)] bg-[var(--color-canvas)]/60 p-4 sm:p-5">
                    <p className="text-sm font-medium text-[var(--color-ink)]">
                      Draft PRD is currently locked
                    </p>
                    <p className="text-sm leading-relaxed text-[var(--color-slate)]">
                      Complete the remaining gate requirement
                      {lockedReasons.length > 1 ? "s" : ""} below to unlock
                      project scoping and publication:
                    </p>
                    <ul className="list-disc space-y-1 pl-5 text-sm text-[var(--color-ink)]">
                      {lockedReasons.map((reason) => (
                        <li key={reason.code}>{reason.message}</li>
                      ))}
                    </ul>
                    <div className="flex flex-wrap gap-2.5 pt-2">
                      <Link
                        href="/onboarding?role=Client"
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[var(--color-accent)] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[var(--color-accent-hover)]"
                      >
                        Continue setup
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </Link>
                      {!account.emailVerified ? (
                        <Link
                          href="/verify-email"
                          className="inline-flex min-h-[44px] items-center rounded-lg border border-[var(--color-accent)] bg-white px-4 py-2 text-sm font-medium text-[var(--color-accent-ink)] transition-colors hover:bg-[var(--color-accent-soft)]"
                        >
                          Confirmation help
                        </Link>
                      ) : null}
                    </div>
                  </div>
                )}
              </>
            ) : isFreelancer ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Sparkles
                      className="h-4 w-4 shrink-0 text-[var(--color-accent)]"
                      aria-hidden="true"
                    />
                    <h2 className="text-base font-medium text-[var(--color-ink)]">
                      Talent matching eligibility
                    </h2>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      matchingGate.allowed
                        ? "bg-[var(--color-ok-surface)] text-[var(--color-ok)]"
                        : "bg-[var(--color-warn-surface)] text-[var(--color-warn)]"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full bg-current"
                    />
                    {matchingGate.allowed ? "Eligible" : "Locked"}
                  </span>
                </div>

                {matchingGate.allowed ? (
                  <div className="mt-4 space-y-3 border-t border-[var(--color-hairline)] pt-4">
                    <p className="text-sm font-medium text-[var(--color-ok)] tabular-nums">
                      Active Freelancer profile · {creditBalance} / 20 credits
                    </p>
                    <p className="max-w-[65ch] text-sm leading-relaxed text-[var(--color-slate)]">
                      Your skills, categories, PKR minimum budget, and
                      availability are active. You are eligible to appear in
                      transparent 5-axis talent matching runs.
                    </p>
                    <div className="pt-1">
                      <Link
                        href="/onboarding?role=Freelancer"
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[var(--color-accent)] bg-white px-3.5 py-2 text-sm font-medium text-[var(--color-accent-ink)] transition-colors hover:bg-[var(--color-accent-soft)]"
                      >
                        Update skills or availability
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 space-y-3 rounded-lg border border-dashed border-[var(--color-line-strong)] bg-[var(--color-canvas)]/60 p-4 sm:p-5">
                    <p className="text-sm font-medium text-[var(--color-ink)]">
                      Matching eligibility is currently locked
                    </p>
                    <p className="text-sm leading-relaxed text-[var(--color-slate)]">
                      Finish the remaining requirement
                      {lockedReasons.length > 1 ? "s" : ""} to appear in talent
                      matching
                      {roleStatus !== "Active"
                        ? " and claim your +10 starting credits"
                        : ""}
                      :
                    </p>
                    <ul className="list-disc space-y-1 pl-5 text-sm text-[var(--color-ink)]">
                      {lockedReasons.map((reason) => (
                        <li key={reason.code}>{reason.message}</li>
                      ))}
                    </ul>
                    <div className="flex flex-wrap gap-2.5 pt-2">
                      <Link
                        href="/onboarding?role=Freelancer"
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[var(--color-accent)] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[var(--color-accent-hover)]"
                      >
                        {roleStatus === "Active"
                          ? "Update availability"
                          : "Continue setup"}
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="space-y-2">
                <h2 className="text-base font-medium text-[var(--color-ink)]">
                  Admin governance account
                </h2>
                <p className="text-sm leading-relaxed text-[var(--color-slate)]">
                  Private Admin accounts do not hold Client or Freelancer
                  marketplace roles and cannot draft PRDs or appear in talent
                  matching.
                </p>
              </div>
            )}
          </section>

          {/* Account summary & recent activity plate */}
          <section className="min-w-0 rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-medium text-[var(--color-ink)]">
                Account &amp; activity
              </h2>
              <Link
                href="/profile"
                className="inline-flex min-h-[36px] items-center gap-1 text-xs font-medium text-[var(--color-accent-ink)] hover:underline"
              >
                <UserCog className="h-3.5 w-3.5" aria-hidden="true" />
                Profile &amp; sessions
              </Link>
            </div>
            <dl className="mt-3 divide-y divide-[var(--color-hairline)] text-sm">
              <div className="flex items-center justify-between gap-3 py-2.5">
                <dt className="text-[var(--color-muted)]">Email</dt>
                <dd>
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
              <div className="flex items-center justify-between gap-3 py-2.5">
                <dt className="text-[var(--color-muted)]">Profile status</dt>
                <dd>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      roleStatus === "Active"
                        ? "bg-[var(--color-ok-surface)] text-[var(--color-ok)]"
                        : "bg-[#F0F1F5] text-[var(--color-slate)]"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full bg-current"
                    />
                    {roleStatus ?? "Admin"}
                  </span>
                </dd>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <dt className="text-[var(--color-muted)]">
                  Synthetic identity
                </dt>
                <dd className="flex items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${identityToneClass}`}
                  >
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full bg-current"
                    />
                    {account.identityStatus}
                  </span>
                  <Link
                    href="/verification"
                    className="text-xs font-medium text-[var(--color-accent-ink)] hover:underline"
                  >
                    Manage
                  </Link>
                </dd>
              </div>
              {isFreelancer ? (
                <div className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="text-[var(--color-muted)]">Credits</dt>
                  <dd className="font-medium text-[var(--color-ink)] tabular-nums">
                    {creditBalance} / 20
                  </dd>
                </div>
              ) : null}
            </dl>

            <div className="mt-4">
              <Link
                href="/verification"
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--color-accent)] bg-white px-3.5 py-2 text-xs font-medium text-[var(--color-accent-ink)] transition-colors hover:bg-[var(--color-accent-soft)]"
              >
                {isFreelancer
                  ? "Identity & competence evidence"
                  : "Synthetic identity verification"}
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            <div className="mt-5 border-t border-[var(--color-hairline)] pt-4">
              <h3 className="text-sm font-medium text-[var(--color-ink)]">
                Recent milestones
              </h3>
              <ul className="mt-2.5 divide-y divide-[var(--color-hairline)]">
                {activity.map((item) => (
                  <li key={item.id} className="py-2.5 first:pt-0 last:pb-0">
                    <p className="text-sm font-medium text-[var(--color-ink)]">
                      {item.title}
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--color-muted)] tabular-nums">
                      {item.detail} · {formatActivityDate(item.timestamp)}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        </div>
      </div>
    </GateSpineShell>
  );
}
