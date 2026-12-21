"use client";

import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import type {
  PrdVersionComparisonDto,
  PrdVersionSummaryDto,
} from "@/server/scoping-service";
import { FIELD_CLASS, LABEL_CLASS } from "./field-styles";

interface PrdVersionDiffProps {
  projectId: string;
  versions: readonly PrdVersionSummaryDto[];
}

type LoadResult =
  | { key: string; kind: "ready"; comparison: PrdVersionComparisonDto }
  | { key: string; kind: "error"; message: string };

const VERSION_DATE = new Intl.DateTimeFormat("en-PK", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export function PrdVersionDiff({ projectId, versions }: PrdVersionDiffProps) {
  const latest = versions[versions.length - 1]?.number ?? null;
  const defaultFrom = versions.length >= 2 ? versions[versions.length - 2]!.number : null;
  // A manual pick only holds until a newer version is saved; then the view follows the newest pair.
  const [picked, setPicked] = useState<{ from: number; to: number; latest: number | null } | null>(
    null,
  );
  const active = picked && picked.latest === latest ? picked : null;
  const from = active ? active.from : defaultFrom;
  const to = active ? active.to : latest;
  const requestKey = from !== null && to !== null ? `${from}:${to}` : null;
  const [result, setResult] = useState<LoadResult | null>(null);

  const setFrom = (value: number) => setPicked({ from: value, to: to ?? value, latest });
  const setTo = (value: number) => setPicked({ from: from ?? value, to: value, latest });

  useEffect(() => {
    if (requestKey === null) return;
    const [fromNumber, toNumber] = requestKey.split(":");
    const controller = new AbortController();
    fetch(
      `/api/projects/${encodeURIComponent(projectId)}/diff?from=${fromNumber}&to=${toNumber}`,
      { signal: controller.signal, cache: "no-store" },
    )
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) {
          setResult({
            key: requestKey,
            kind: "error",
            message: body?.error?.message ?? "Could not load the comparison.",
          });
          return;
        }
        setResult({ key: requestKey, kind: "ready", comparison: body as PrdVersionComparisonDto });
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setResult({
          key: requestKey,
          kind: "error",
          message: "Could not load the comparison. Check your connection.",
        });
      });
    return () => controller.abort();
  }, [projectId, requestKey]);

  const current = result && result.key === requestKey ? result : null;
  const loading = requestKey !== null && current === null;

  if (versions.length < 2) {
    return (
      <div className="rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] p-5">
        <p className="text-sm font-medium text-[var(--color-rail)]">
          {versions.length === 0 ? "No saved versions yet" : "Only v1 is saved"}
        </p>
        <p className="mt-1 text-sm leading-relaxed text-[var(--color-muted)]">
          Save the draft as a version, edit it, then save again. Each version is frozen,
          and the diff here shows exactly what changed between them.
        </p>
        {versions.length === 1 ? <VersionList versions={versions} /> : null}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] p-4 sm:flex-row sm:items-end">
        <div className="sm:w-40">
          <label htmlFor="diff-from" className={LABEL_CLASS}>
            Compare
          </label>
          <select
            id="diff-from"
            value={from ?? ""}
            onChange={(event) => setFrom(Number(event.target.value))}
            className={`${FIELD_CLASS} mt-1`}
          >
            {versions.map((version) => (
              <option key={version.id} value={version.number}>
                v{version.number}
              </option>
            ))}
          </select>
        </div>
        <ArrowRight
          className="hidden h-4 w-4 shrink-0 text-[var(--color-muted)] sm:mb-3 sm:block"
          aria-hidden="true"
        />
        <div className="sm:w-40">
          <label htmlFor="diff-to" className={LABEL_CLASS}>
            With
          </label>
          <select
            id="diff-to"
            value={to ?? ""}
            onChange={(event) => setTo(Number(event.target.value))}
            className={`${FIELD_CLASS} mt-1`}
          >
            {versions.map((version) => (
              <option key={version.id} value={version.number}>
                v{version.number}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div aria-live="polite" aria-busy={loading}>
        {loading ? (
          <p className="text-sm text-[var(--color-muted)]">Comparing v{from} and v{to}…</p>
        ) : null}
        {current?.kind === "error" ? (
          <p role="alert" className="rounded-lg bg-[var(--color-fail-surface)] px-3.5 py-2.5 text-sm text-[var(--color-fail)]">
            {current.message}
          </p>
        ) : null}
        {current?.kind === "ready" ? <DiffBody comparison={current.comparison} /> : null}
      </div>

      <VersionList versions={versions} />
    </div>
  );
}

function DiffBody({ comparison }: { comparison: PrdVersionComparisonDto }) {
  const { from, to, diff } = comparison;
  if (diff.unchanged) {
    return (
      <p className="rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] p-4 text-sm text-[var(--color-muted)]">
        v{from.number} and v{to.number} are identical.
      </p>
    );
  }
  return (
    <div className="space-y-3">
      <p className="text-sm text-[var(--color-muted)]">
        {diff.changes.length} {diff.changes.length === 1 ? "field changed" : "fields changed"} from
        v{from.number} to v{to.number}.
      </p>
      {diff.changes.map((change) => (
        <section
          key={change.field}
          aria-label={`${change.label} changes`}
          className="overflow-hidden rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)]"
        >
          <h3 className="border-b border-[var(--color-hairline)] px-4 py-2.5 text-[13px] font-medium text-[var(--color-rail)]">
            {change.label}
          </h3>
          {change.kind === "value" ? (
            <dl className="grid grid-cols-1 gap-2 px-4 py-3 text-sm sm:grid-cols-2">
              <div className="min-w-0 rounded-lg bg-[var(--color-fail-surface)] px-3 py-2">
                <dt className="text-xs text-[var(--color-fail)]">v{from.number}</dt>
                <dd className="break-words text-[var(--color-ink)] line-through decoration-[var(--color-fail)]/60">
                  {change.before}
                </dd>
              </div>
              <div className="min-w-0 rounded-lg bg-[var(--color-ok-surface)] px-3 py-2">
                <dt className="text-xs text-[var(--color-ok)]">v{to.number}</dt>
                <dd className="break-words text-[var(--color-ink)]">{change.after}</dd>
              </div>
            </dl>
          ) : (
            <ol className="py-1 text-[13px] leading-relaxed">
              {change.ops.map((op, index) => (
                <li
                  key={index}
                  className={`flex gap-2 px-4 py-0.5 ${
                    op.kind === "added"
                      ? "bg-[var(--color-ok-surface)] text-[var(--color-ink)]"
                      : op.kind === "removed"
                        ? "bg-[var(--color-fail-surface)] text-[var(--color-ink)]"
                        : "text-[var(--color-muted)]"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`w-3 shrink-0 select-none ${
                      op.kind === "added"
                        ? "text-[var(--color-ok)]"
                        : op.kind === "removed"
                          ? "text-[var(--color-fail)]"
                          : ""
                    }`}
                  >
                    {op.kind === "added" ? "+" : op.kind === "removed" ? "−" : " "}
                  </span>
                  <span className="min-w-0 break-words whitespace-pre-wrap">
                    {op.kind !== "same" ? (
                      <span className="sr-only">{op.kind === "added" ? "Added: " : "Removed: "}</span>
                    ) : null}
                    {op.text || " "}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>
      ))}
    </div>
  );
}

function VersionList({ versions }: { versions: readonly PrdVersionSummaryDto[] }) {
  return (
    <div className="mt-4">
      <h3 className="text-xs text-[var(--color-muted)]">Saved versions</h3>
      <ul className="mt-2 divide-y divide-[var(--color-hairline)] rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)]">
        {[...versions].reverse().map((version) => (
          <li key={version.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm">
            <span className="font-medium text-[var(--color-rail)]">v{version.number}</span>
            <span className="text-[var(--color-muted)]">
              {version.status} · {VERSION_DATE.format(new Date(version.createdAt))}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
