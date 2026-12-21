"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { BadgeCheck, X } from "lucide-react";
import type { PublicPassportDto } from "@/server/passport-service";

interface PassportSlideOverProps {
  accountId: string;
  fallbackName: string;
  onClose: () => void;
}

type LoadState =
  | { kind: "loading" }
  | { kind: "ready"; passport: PublicPassportDto }
  | { kind: "error"; message: string };

const DATE = new Intl.DateTimeFormat("en-PK", { month: "short", year: "numeric" });

/** Right-hand slide-over showing the sanitised public Passport (never email, files or pending items). */
export function PassportSlideOver({ accountId, fallbackName, onClose }: PassportSlideOverProps) {
  const [state, setState] = useState<LoadState>({ kind: "loading" });
  const closeRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/passport/${encodeURIComponent(accountId)}`, { cache: "no-store" })
      .then(async (res) => {
        const body = (await res.json().catch(() => null)) as PublicPassportDto | { error?: { message?: string } } | null;
        if (cancelled) return;
        if (!res.ok || !body || "error" in body) {
          setState({ kind: "error", message: "This Passport is not public right now." });
        } else {
          setState({ kind: "ready", passport: body as PublicPassportDto });
        }
      })
      .catch(() => !cancelled && setState({ kind: "error", message: "The Passport could not be loaded." }));
    return () => {
      cancelled = true;
    };
  }, [accountId]);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== "Tab" || !panelRef.current) return;
      const focusable = panelRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      previous?.focus();
    };
  }, [onClose]);

  const name = state.kind === "ready" ? state.passport.displayName : fallbackName;
  const initials = name
    .split(/\s+/)
    .map((part) => part[0] ?? "")
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="fixed inset-0 z-40">
      <button
        type="button"
        aria-label="Close Passport"
        tabIndex={-1}
        onClick={onClose}
        className="absolute inset-0 h-full w-full bg-[#1B1547]/25"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="passport-slide-over-title"
        className="absolute inset-y-0 right-0 flex w-full max-w-[400px] flex-col overflow-y-auto border-l border-[var(--color-hairline)] bg-[var(--color-surface)] px-5 pt-5 pb-8 shadow-[-12px_0_32px_rgba(27,21,71,0.08)] motion-safe:animate-[kx-slide-in_200ms_ease-out]"
      >
        <div className="flex items-start justify-between gap-3">
          <p className="text-xs font-medium tracking-[0.06em] text-[var(--color-muted)] uppercase">
            Reputation Passport · public view
          </p>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close Passport"
            className="-mt-1 -mr-1 inline-flex h-9 w-9 items-center justify-center rounded-lg text-[var(--color-ink)] hover:bg-[var(--color-canvas)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 flex items-center gap-3">
          <span
            aria-hidden="true"
            className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[var(--color-accent-soft)] text-sm font-medium text-[var(--color-accent-ink)]"
          >
            {initials || "?"}
          </span>
          <div className="min-w-0">
            <h2 id="passport-slide-over-title" className="truncate text-lg font-medium text-[var(--color-ink)]">
              {name}
            </h2>
            {state.kind === "ready" && state.passport.headline ? (
              <p className="truncate text-sm text-[var(--color-muted)]">{state.passport.headline}</p>
            ) : null}
          </div>
        </div>

        {state.kind === "loading" ? (
          <p role="status" className="mt-6 text-sm text-[var(--color-muted)]">
            Loading Passport…
          </p>
        ) : null}
        {state.kind === "error" ? (
          <p role="alert" className="mt-6 text-sm text-[var(--color-fail)]">
            {state.message}
          </p>
        ) : null}

        {state.kind === "ready" ? (
          <>
            <ul className="mt-4 flex flex-wrap gap-2 text-xs font-medium">
              {state.passport.identityVerified ? (
                <li className="inline-flex items-center gap-1 rounded-full bg-[var(--color-ok-surface)] px-2.5 py-1 text-[var(--color-ok)]">
                  <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Identity verified
                </li>
              ) : null}
              <li className="rounded-full bg-[#F0F1F5] px-2.5 py-1 text-[var(--color-slate)]">
                {state.passport.badgeTier === "None" ? "No badge yet" : `${state.passport.badgeTier} tier`}
              </li>
              <li className="rounded-full bg-[var(--color-accent-soft)] px-2.5 py-1 text-[var(--color-accent-ink)]">
                {state.passport.competencyPoints} competency pts
              </li>
            </ul>

            <dl className="mt-4 grid grid-cols-2 overflow-hidden rounded-xl border border-[var(--color-hairline)] text-sm">
              <div className="border-r border-[var(--color-hairline)] p-3">
                <dt className="text-xs text-[var(--color-muted)]">Reputation</dt>
                <dd className="mt-1 text-[var(--color-ink)] tabular-nums">
                  {state.passport.reputationScore}
                  {state.passport.reputationIsDefault ? (
                    <span className="ml-1 text-xs text-[var(--color-warn)]">default</span>
                  ) : null}
                </dd>
              </div>
              <div className="p-3">
                <dt className="text-xs text-[var(--color-muted)]">Availability</dt>
                <dd className="mt-1 text-[var(--color-ink)]">{state.passport.availability}</dd>
              </div>
            </dl>

            {state.passport.skills.length ? (
              <section className="mt-5" aria-labelledby="passport-skills">
                <h3 id="passport-skills" className="text-sm font-medium text-[var(--color-ink)]">
                  Skills
                </h3>
                <ul className="mt-2 flex flex-wrap gap-1.5">
                  {state.passport.skills.map((skill) => (
                    <li
                      key={skill}
                      className="rounded-lg border border-[var(--color-line-strong)] px-2.5 py-1 text-xs text-[var(--color-ink)]"
                    >
                      {skill}
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            <section className="mt-5" aria-labelledby="passport-certs">
              <h3 id="passport-certs" className="text-sm font-medium text-[var(--color-ink)]">
                Approved certificates
              </h3>
              {state.passport.approvedCertificates.length ? (
                <ul className="mt-2 divide-y divide-[var(--color-hairline)]">
                  {state.passport.approvedCertificates.map((cert) => (
                    <li key={cert.id} className="py-2.5">
                      <p className="text-sm text-[var(--color-ink)]">{cert.title}</p>
                      <p className="text-xs text-[var(--color-muted)]">
                        {cert.issuer}
                        {cert.expiryDate ? ` · valid to ${DATE.format(new Date(cert.expiryDate))}` : ""}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-sm text-[var(--color-muted)]">None approved yet.</p>
              )}
            </section>

            <p className="mt-6 text-xs leading-relaxed text-[var(--color-muted)]">
              Email, private files and pending items are never shown on a Passport.
            </p>
            <Link
              href={`/passport/${encodeURIComponent(accountId)}`}
              className="mt-3 text-sm font-medium text-[var(--color-accent-ink)] hover:underline"
            >
              Open the public Passport page
            </Link>
          </>
        ) : null}
      </div>
    </div>
  );
}
