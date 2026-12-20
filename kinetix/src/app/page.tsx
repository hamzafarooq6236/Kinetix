import Link from "next/link";

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center px-6 py-16">
      <div className="rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] p-8">
        <p className="text-xs font-medium tracking-[0.14em] text-[var(--color-accent)] uppercase">
          Kinetix · Increment 1 Foundation
        </p>
        <h1 className="mt-3 text-3xl font-medium tracking-tight text-[var(--color-ink)]">
          Platform skeleton online.
        </h1>
        <p className="mt-3 max-w-prose text-sm leading-relaxed text-[var(--color-muted)]">
          Core infrastructure services (PostgreSQL 18 with pgvector 0.8, Redis
          7.4 with BullMQ 6, SeaweedFS S3 object storage, and Caddy TLS proxy)
          are wired and ready for Increment 1 modules.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href="/register"
            className="inline-flex items-center rounded-lg bg-[var(--color-accent)] px-4 py-2.5 text-sm font-medium text-white transition-opacity hover:opacity-90"
          >
            Create account
          </Link>
          <Link
            href="/signin"
            className="inline-flex items-center rounded-lg bg-[var(--color-rail)] px-4 py-2.5 text-sm font-medium text-white transition-opacity hover:opacity-90"
          >
            Sign in
          </Link>
          <Link
            href="/health"
            className="inline-flex items-center rounded-lg border border-[var(--color-hairline)] bg-[var(--color-surface)] px-4 py-2.5 text-sm font-medium text-[var(--color-ink)] hover:bg-[var(--color-canvas)]"
          >
            Inspect live system health
          </Link>
        </div>
      </div>
    </main>
  );
}
