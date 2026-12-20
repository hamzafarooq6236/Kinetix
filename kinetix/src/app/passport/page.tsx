import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  ExternalLink,
  EyeOff,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { CopyPassportLink } from "@/components/passport/copy-passport-link";
import { PublicPassportView } from "@/components/passport/public-passport-view";
import { GateSpineShell } from "@/components/workspace/gate-spine-shell";
import { RoleSwitcher } from "@/components/workspace/role-switcher";
import { getCurrentSession } from "@/server/auth-service";
import { getOwnerPassportOverview } from "@/server/passport-service";

export const dynamic = "force-dynamic";

export default async function OwnerPassportPage() {
  const activeSession = await getCurrentSession();
  if (!activeSession) {
    redirect("/signin?next=/passport");
  }
  if (activeSession.account.isAdmin) {
    redirect("/admin/queue");
  }

  const overview = await getOwnerPassportOverview(activeSession.account.id);
  const isPublished = overview.publicPassport !== null;

  const spineSteps = [
    {
      id: "freelancer-active",
      label: "1. Active Freelancer profile",
      detail:
        overview.freelancerProfileStatus === "Active"
          ? "Active · Public Passport live"
          : overview.freelancerProfileStatus === "Incomplete"
            ? "Draft saved · Activate to publish"
            : "Not started yet",
      done: overview.freelancerProfileStatus === "Active",
    },
    {
      id: "identity-verified",
      label: "2. Synthetic identity check",
      detail:
        overview.identityStatus === "Approved"
          ? "Approved · Verified seal live"
          : `Status: ${overview.identityStatus}`,
      done: overview.identityStatus === "Approved",
    },
    {
      id: "approved-evidence",
      label: "3. Approved credentials",
      detail:
        overview.evidenceCounts.approvedActive > 0
          ? `${overview.evidenceCounts.approvedActive} approved unexpired`
          : "Upload certificates for +5 pts each",
      done: overview.evidenceCounts.approvedActive > 0,
    },
    {
      id: "first-project",
      label: "4. Completed project delivery",
      detail:
        (overview.publicPassport?.completedProjects ?? 0) > 0
          ? `${overview.publicPassport?.completedProjects} delivered`
          : "Unlocks Bronze tier (Increment 2)",
      done: (overview.publicPassport?.completedProjects ?? 0) > 0,
    },
  ];

  const completedSteps = spineSteps.filter((step) => step.done).length;
  const progressPercent = Math.round((completedSteps / spineSteps.length) * 100);
  const firstOpenIndex = spineSteps.findIndex((step) => !step.done);
  const currentStepIndex =
    firstOpenIndex === -1 ? spineSteps.length - 1 : firstOpenIndex;

  const hiddenCount =
    overview.evidenceCounts.pending +
    overview.evidenceCounts.rejected +
    overview.evidenceCounts.revoked +
    overview.evidenceCounts.expired;

  return (
    <GateSpineShell
      activeNav="passport"
      spineEyebrow={`Passport · ${overview.displayName}`}
      spineTitle={`Readiness ${completedSteps}/${spineSteps.length}`}
      spineChip={
        isPublished
          ? { label: "Publicly live", tone: "ok" }
          : { label: "Unpublished", tone: "warn" }
      }
      steps={spineSteps}
      currentStepIndex={currentStepIndex}
      progressPercent={progressPercent}
      spineFooter={
        <div className="space-y-4 border-t border-[var(--color-hairline)] pt-4">
          <RoleSwitcher
            compact
            activeRole={overview.activeRole}
            activeRoles={overview.activeRoles}
            clientProfileStatus={overview.clientProfileStatus}
            freelancerProfileStatus={overview.freelancerProfileStatus}
            inactiveSecondRole={overview.inactiveSecondRole}
          />
          <Link
            href="/verification"
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#D7D9E3] bg-white px-3 py-2 text-xs font-medium text-[var(--color-rail)] transition-colors hover:bg-[var(--color-canvas)]"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-[var(--color-accent)]" aria-hidden="true" />
            Manage verification &amp; evidence
          </Link>
        </div>
      }
    >
      <div className="space-y-6">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--color-hairline)] pb-5">
          <div>
            <p className="text-xs font-medium tracking-[0.12em] text-[var(--color-accent)] uppercase">
              Owner Passport Control
            </p>
            <h1 className="mt-1 text-2xl font-medium tracking-tight text-[var(--color-rail)]">
              Reputation Passport
            </h1>
            <p className="mt-1 text-sm text-[var(--color-muted)]">
              Preview the exact public folio visible to Clients and unauthenticated
              visitors.
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <Link
              href="/verification"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D7D9E3] bg-white px-3.5 py-2 text-xs font-medium text-[var(--color-ink)] hover:bg-[var(--color-canvas)]"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-[var(--color-accent)]" aria-hidden="true" />
              Verification hub
            </Link>
            <SignOutButton />
          </div>
        </header>

        {isPublished && overview.publicPassport ? (
          <>
            {/* Shareable public link bar */}
            <section className="rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] p-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-xs font-medium tracking-[0.08em] text-[var(--color-muted)] uppercase">
                    Public shareable URL
                  </p>
                  <p className="mt-1 truncate font-mono text-sm text-[var(--color-rail)]">
                    {overview.publicPath}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <CopyPassportLink publicPath={overview.publicPath} />
                  <Link
                    href={overview.publicPath}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#D7D9E3] bg-white px-3.5 py-2 text-xs font-medium text-[var(--color-ink)] hover:bg-[var(--color-canvas)]"
                  >
                    Open public view
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-hairline)] pt-3.5 text-xs text-[var(--color-muted)]">
                <span className="inline-flex items-center gap-1.5">
                  <EyeOff className="h-3.5 w-3.5 text-[var(--color-accent)]" aria-hidden="true" />
                  Email, private evidence files, synthetic MOCK-* references, and
                  non-approved or expired items are never exposed publicly.
                </span>
                {hiddenCount > 0 ? (
                  <Link
                    href="/verification"
                    className="font-medium text-[var(--color-accent)] hover:underline"
                  >
                    {hiddenCount} private/non-approved item
                    {hiddenCount === 1 ? "" : "s"} in verification hub
                  </Link>
                ) : null}
              </div>
            </section>

            {/* Exact live public preview */}
            <div>
              <p className="mb-3 text-xs font-medium tracking-[0.1em] text-[var(--color-muted)] uppercase">
                Live public preview
              </p>
              <PublicPassportView passport={overview.publicPassport} />
            </div>
          </>
        ) : (
          <section className="rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] p-6">
            <div className="flex items-start gap-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--color-accent-soft)] text-[var(--color-accent)]">
                <Sparkles className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="space-y-2">
                <span className="inline-flex items-center rounded-full bg-[var(--color-warn-surface)] px-2.5 py-0.5 text-xs font-medium text-[var(--color-warn)]">
                  Freelancer profile {overview.freelancerProfileStatus ?? "not activated"}
                </span>
                <h2 className="text-lg font-medium text-[var(--color-rail)]">
                  Activate your Freelancer role to publish your Reputation Passport
                </h2>
                <p className="max-w-prose text-sm leading-relaxed text-[var(--color-muted)]">
                  Public Reputation Passports are generated only for accounts with an{" "}
                  <strong className="font-medium text-[var(--color-ink)]">Active</strong>{" "}
                  Freelancer profile. Right now,{" "}
                  <code className="rounded bg-[var(--color-canvas)] px-1.5 py-0.5 text-xs text-[var(--color-rail)]">
                    {overview.publicPath}
                  </code>{" "}
                  returns 404 to public visitors. Completing Freelancer setup also
                  grants +10 starting Earn-to-Bid credits without disturbing your
                  Client role.
                </p>
                <div className="flex flex-wrap gap-3 pt-2">
                  <Link
                    href="/onboarding?role=Freelancer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-accent)] px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90"
                  >
                    {overview.freelancerProfileStatus === "Incomplete"
                      ? "Continue Freelancer setup"
                      : "Activate Freelancer role"}
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                  <Link
                    href="/verification"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#D7D9E3] bg-white px-4 py-2 text-sm font-medium text-[var(--color-ink)] hover:bg-[var(--color-canvas)]"
                  >
                    Open verification hub
                  </Link>
                </div>
              </div>
            </div>
          </section>
        )}
      </div>
    </GateSpineShell>
  );
}
