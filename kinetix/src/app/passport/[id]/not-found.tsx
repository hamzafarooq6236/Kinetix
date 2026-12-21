import Link from "next/link";
import { ShieldAlert } from "lucide-react";

export default function PassportNotFound() {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center bg-[var(--color-canvas)] px-4 py-16 text-[var(--color-ink)] sm:px-6">
      <section className="rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] p-5 sm:p-7">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--color-accent-soft)] text-[var(--color-accent-ink)]">
          <ShieldAlert className="h-5 w-5" aria-hidden="true" />
        </div>
        <h1 className="mt-4 text-2xl font-medium tracking-tight text-[var(--color-ink)]">
          Passport unavailable
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[var(--color-slate)]">
          This Reputation Passport could not be found. Passports are published
          only for active Freelancer profiles in good standing.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center rounded-lg bg-[var(--color-accent)] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[var(--color-accent-hover)]"
          >
            Return home
          </Link>
          <Link
            href="/signin"
            className="inline-flex min-h-[44px] items-center rounded-lg border border-[var(--color-line-strong)] bg-[var(--color-surface)] px-4 py-2 text-sm font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-canvas)]"
          >
            Sign in
          </Link>
        </div>
      </section>
    </main>
  );
}
