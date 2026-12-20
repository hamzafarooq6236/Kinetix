import Link from "next/link";
import { getHealthReport } from "@/server/infra/health";

export const dynamic = "force-dynamic";

function StatusBadge({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span
      className={
        ok
          ? "inline-flex items-center rounded-md bg-[var(--color-ok-surface)] px-2.5 py-1 text-xs font-medium text-[var(--color-ok)]"
          : "inline-flex items-center rounded-md bg-[var(--color-fail-surface)] px-2.5 py-1 text-xs font-medium text-[var(--color-fail)]"
      }
    >
      {label}
    </span>
  );
}

export default async function HealthPage() {
  const report = await getHealthReport();
  const { db, redis, storage } = report.services;

  return (
    <main className="mx-auto max-w-3xl px-6 py-12">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--color-hairline)] pb-6">
        <div>
          <p className="text-xs font-medium tracking-[0.14em] text-[var(--color-accent)] uppercase">
            Kinetix Infrastructure
          </p>
          <h1 className="mt-1 text-2xl font-medium tracking-tight text-[var(--color-ink)]">
            System Health
          </h1>
          <p className="mt-1 text-xs text-[var(--color-muted)]">
            Checked at {report.checkedAt}
          </p>
        </div>
        <StatusBadge
          ok={report.ok}
          label={report.ok ? "All systems healthy" : "System degraded"}
        />
      </div>

      <section
        aria-label="Service status checks"
        className="mt-6 divide-y divide-[var(--color-hairline)] overflow-hidden rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)]"
      >
        <div className="flex flex-wrap items-start justify-between gap-4 p-5">
          <div>
            <h2 className="text-base font-medium text-[var(--color-ink)]">
              PostgreSQL 18 + pgvector
            </h2>
            <p className="mt-1 text-sm text-[var(--color-muted)]">
              {db.ok
                ? db.pgvector
                  ? `Connected · pgvector ${db.pgvectorVersion ?? "enabled"} · ${db.latencyMs} ms`
                  : `Connected, but pgvector extension is missing · ${db.latencyMs} ms`
                : db.error ?? "Database unreachable"}
            </p>
          </div>
          <StatusBadge
            ok={db.ok && db.pgvector}
            label={db.ok && db.pgvector ? "Healthy" : "Degraded"}
          />
        </div>

        <div className="flex flex-wrap items-start justify-between gap-4 p-5">
          <div>
            <h2 className="text-base font-medium text-[var(--color-ink)]">
              Redis 7.4 (BullMQ Queue &amp; Pub/Sub)
            </h2>
            <p className="mt-1 text-sm text-[var(--color-muted)]">
              {redis.ok
                ? `Connected · ${redis.details ?? "PONG"} · ${redis.latencyMs} ms`
                : redis.error ?? "Redis unreachable"}
            </p>
          </div>
          <StatusBadge ok={redis.ok} label={redis.ok ? "Healthy" : "Degraded"} />
        </div>

        <div className="flex flex-wrap items-start justify-between gap-4 p-5">
          <div>
            <h2 className="text-base font-medium text-[var(--color-ink)]">
              Object Storage (SeaweedFS S3)
            </h2>
            <p className="mt-1 text-sm text-[var(--color-muted)]">
              {storage.ok
                ? `Connected · Buckets: ${storage.buckets.join(", ")} · ${storage.latencyMs} ms`
                : storage.error ?? "Object storage unreachable"}
            </p>
          </div>
          <StatusBadge
            ok={storage.ok}
            label={storage.ok ? "Healthy" : "Degraded"}
          />
        </div>
      </section>

      <div className="mt-6 flex items-center justify-between text-sm text-[var(--color-muted)]">
        <Link href="/" className="underline underline-offset-4 hover:text-[var(--color-ink)]">
          Back to home
        </Link>
        <a
          href="/api/health"
          className="underline underline-offset-4 hover:text-[var(--color-ink)]"
        >
          JSON endpoint (/api/health)
        </a>
      </div>
    </main>
  );
}
