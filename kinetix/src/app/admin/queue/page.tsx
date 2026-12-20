import Link from "next/link";
import { redirect } from "next/navigation";
import {
  CheckCircle2,
  ClipboardList,
  FileCheck2,
  ScrollText,
  ShieldAlert,
} from "lucide-react";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { getCurrentSession } from "@/server/auth-service";

export const dynamic = "force-dynamic";

const QUEUE_STREAMS = [
  {
    id: "identity",
    label: "Identity declarations",
    detail: "Synthetic MOCK-* checks",
    pending: 0,
  },
  {
    id: "evidence",
    label: "Competence evidence",
    detail: "Private PDF / image review",
    pending: 0,
  },
  {
    id: "held-prds",
    label: "Held project versions",
    detail: "CAP-07 screening referrals",
    pending: 0,
  },
] as const;

export default async function AdminQueuePage() {
  const activeSession = await getCurrentSession();
  if (!activeSession || !activeSession.account.isAdmin) {
    redirect("/signin");
  }

  const { account } = activeSession;
  const totalPending = QUEUE_STREAMS.reduce(
    (sum, item) => sum + item.pending,
    0,
  );

  return (
    <>
      <aside
        aria-label="Review queue summary"
        className="w-full shrink-0 border-b border-[var(--color-hairline)] bg-[var(--color-surface)] p-5 md:w-[268px] md:border-r md:border-b-0 md:p-6"
      >
        <div className="flex items-baseline justify-between">
          <h2 className="text-sm font-medium text-[var(--color-rail)]">
            Review Queue {totalPending}/0
          </h2>
          <span className="text-xs text-[var(--color-muted)]">Clear</span>
        </div>

        <div
          aria-hidden="true"
          className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[var(--color-track)] md:hidden"
        >
          <div
            className="h-full w-full rounded-full"
            style={{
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
            className="absolute top-3 bottom-3 left-[7px] w-[3px] rounded-full"
            style={{
              backgroundImage:
                "linear-gradient(180deg, #7fd8d0 0%, #c9b8f0 55%, #5b4fd6 100%)",
            }}
          />
          {QUEUE_STREAMS.map((stream, index) => (
            <li
              key={stream.id}
              className={`relative flex items-start justify-between gap-2 rounded-lg py-2 pr-2.5 pl-6 ${
                index === 0 ? "bg-[var(--color-accent-soft)]" : ""
              }`}
            >
              <span
                aria-hidden="true"
                className="absolute top-3 left-[2px] h-3.5 w-3.5 rounded-full border-2 border-[var(--color-accent)] bg-[var(--color-accent)]"
              />
              <div className="min-w-0">
                <p className="text-sm font-medium text-[var(--color-ink)]">
                  {stream.label}
                </p>
                <p className="text-xs text-[var(--color-muted)]">
                  {stream.detail}
                </p>
              </div>
              <span className="shrink-0 rounded-md bg-[var(--color-canvas)] px-2 py-0.5 text-xs font-medium text-[var(--color-muted)]">
                {stream.pending}
              </span>
            </li>
          ))}
        </ol>

        <div className="mt-6 border-t border-[var(--color-hairline)] pt-4">
          <Link
            href="/admin/audit"
            className="flex items-center justify-between rounded-lg border border-[var(--color-hairline)] bg-[var(--color-canvas)] px-3 py-2 text-xs font-medium text-[var(--color-rail)] transition-colors hover:bg-[var(--color-accent-soft)]"
          >
            <span className="inline-flex items-center gap-2">
              <ScrollText className="h-3.5 w-3.5 text-[var(--color-accent)]" aria-hidden="true" />
              Audit log &amp; CSV export
            </span>
            <span aria-hidden="true">&rarr;</span>
          </Link>
        </div>
      </aside>

      <main className="flex-1 px-5 py-6 sm:px-8 sm:py-8">
        <div className="mx-auto max-w-4xl space-y-6">
          <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--color-hairline)] pb-5">
            <div>
              <p className="text-xs font-medium tracking-[0.14em] text-[var(--color-accent)] uppercase">
                Admin Control Tower
              </p>
              <h1 className="mt-1 text-2xl font-medium tracking-tight text-[var(--color-rail)]">
                Review queue
              </h1>
            </div>
            <div className="flex items-center gap-3">
              <Link
                href="/admin/audit"
                className="inline-flex items-center gap-2 rounded-lg bg-[var(--color-accent)] px-3.5 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90"
              >
                <ScrollText className="h-4 w-4" aria-hidden="true" />
                <span>Inspect audit log</span>
              </Link>
              <SignOutButton />
            </div>
          </header>

          <section
            aria-label="Audit policy notice"
            className="flex items-start gap-3 rounded-xl border border-[#e9d5b3] bg-[var(--color-warn-surface)] px-4 py-3.5 text-sm text-[var(--color-warn)]"
          >
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p>
              Every evidence file view, approval or rejection decision, and
              audit log inspection is recorded in Kinetix&apos;s append-only
              audit log with a mandatory stated reason.
            </p>
          </section>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <section className="rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] p-6">
              <div className="flex items-center gap-2 text-[var(--color-rail)]">
                <ClipboardList
                  className="h-4 w-4 text-[var(--color-accent)]"
                  aria-hidden="true"
                />
                <h2 className="text-base font-medium">Pending submissions</h2>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-[var(--color-muted)]">
                There are no pending identity declarations, competence evidence
                uploads, or held project postings awaiting review right now.
                Incoming verification submissions will appear here for side-by-side
                inspection and reason-logged decisions.
              </p>
              <div className="mt-5 flex flex-wrap gap-3">
                <Link
                  href="/admin/audit"
                  className="inline-flex items-center gap-2 rounded-lg border border-[var(--color-hairline)] bg-[var(--color-surface)] px-3.5 py-2 text-sm font-medium text-[var(--color-ink)] hover:bg-[var(--color-canvas)]"
                >
                  <FileCheck2 className="h-4 w-4 text-[var(--color-accent)]" aria-hidden="true" />
                  <span>Open purpose-gated audit log</span>
                </Link>
              </div>
            </section>

            <section className="rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] p-6">
              <h2 className="text-base font-medium text-[var(--color-rail)]">
                Administrator scope
              </h2>
              <dl className="mt-4 space-y-3 text-sm">
                <div className="flex items-center justify-between border-b border-[var(--color-hairline)] pb-2.5">
                  <dt className="text-[var(--color-muted)]">Signed in as</dt>
                  <dd className="font-medium text-[var(--color-ink)]">
                    {account.displayName}
                  </dd>
                </div>
                <div className="flex items-center justify-between border-b border-[var(--color-hairline)] pb-2.5">
                  <dt className="text-[var(--color-muted)]">Email</dt>
                  <dd className="font-medium text-[var(--color-ink)]">
                    {account.email}
                  </dd>
                </div>
                <div className="flex items-center justify-between border-b border-[var(--color-hairline)] pb-2.5">
                  <dt className="text-[var(--color-muted)]">Role isolation</dt>
                  <dd className="inline-flex items-center gap-1.5 font-medium text-[var(--color-ok)]">
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span>Admin only</span>
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-[var(--color-muted)]">
                    Marketplace profiles
                  </dt>
                  <dd className="font-medium text-[var(--color-ink)]">
                    None permitted
                  </dd>
                </div>
              </dl>
            </section>
          </div>
        </div>
      </main>
    </>
  );
}
