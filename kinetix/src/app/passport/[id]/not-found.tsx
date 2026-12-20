import Link from "next/link";
import { ShieldAlert } from "lucide-react";

export default function PassportNotFound() {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center bg-[var(--color-canvas)] px-6 py-16 text-[var(--color-ink)]">
      <section className="rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] p-7">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--color-accent-soft)] text-[var(--color-accent)]">
          <ShieldAlert className="h-5 w-5" aria-hidden="true" />
        </div>
        <p className="mt-4 text-xs font-medium tracking-[0.12em] text-[var(--color-accent)] uppercase">
          Reputation Passport
        </p>
        <h1 className="mt-1 text-2xl font-medium tracking-tight text-[var(--color-rail)]">
          Passport unavailable
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[var(--color-muted)]">
          This Reputation Passport could not be found. Passports are published
          only for active Freelancer profiles in good standing.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href="/"
            className="inline-flex items-center rounded-lg bg-[var(--color-accent)] px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90"
          >
            Return home
          </Link>
          <Link
            href="/signin"
            className="inline-flex items-center rounded-lg border border-[#D7D9E3] bg-white px-4 py-2 text-sm font-medium text-[var(--color-ink)] hover:bg-[var(--color-canvas)]"
          >
            Sign in
          </Link>
        </div>
      </section>
    </main>
  );
}
