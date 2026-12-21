"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import {
  Activity,
  BadgeCheck,
  ClipboardCheck,
  FolderKanban,
  LayoutDashboard,
  ShieldCheck,
} from "lucide-react";
import { SignOutButton } from "@/components/auth/sign-out-button";

export type WorkspaceNavKey =
  | "home"
  | "onboarding"
  | "projects"
  | "verify"
  | "passport"
  | "health";

export interface GateSpineStep {
  id: string;
  label: string;
  detail?: string;
  done: boolean;
}

export interface GateSpineChip {
  label: string;
  tone: "neutral" | "ok" | "warn" | "fail" | "accent";
}

export interface GateSpineShellProps {
  activeNav: WorkspaceNavKey;
  spineEyebrow: string;
  spineTitle: string;
  spineChip?: GateSpineChip;
  steps: readonly GateSpineStep[];
  currentStepIndex: number;
  progressPercent: number;
  onStepClick?: (stepIndex: number) => void;
  spineFooter?: ReactNode;
  /** Widens the work area (e.g. ScopeScribe canvas + a right rail column). */
  wide?: boolean;
  children: ReactNode;
}

const NAV_ITEMS: readonly {
  key: WorkspaceNavKey;
  href: string;
  label: string;
  Icon: typeof LayoutDashboard;
}[] = [
  { key: "home", href: "/dashboard", label: "Home", Icon: LayoutDashboard },
  { key: "onboarding", href: "/onboarding", label: "Setup", Icon: ClipboardCheck },
  { key: "projects", href: "/projects", label: "Projects", Icon: FolderKanban },
  { key: "verify", href: "/verification", label: "Verify", Icon: ShieldCheck },
  { key: "passport", href: "/passport", label: "Passport", Icon: BadgeCheck },
  { key: "health", href: "/health", label: "Health", Icon: Activity },
];

const CHIP_TONE_CLASSES: Record<GateSpineChip["tone"], string> = {
  neutral: "bg-[#F0F1F5] text-[#4B5165]",
  ok: "bg-[var(--color-ok-surface)] text-[var(--color-ok)]",
  warn: "bg-[var(--color-warn-surface)] text-[var(--color-warn)]",
  fail: "bg-[var(--color-fail-surface)] text-[var(--color-fail)]",
  accent: "bg-[var(--color-accent-soft)] text-[var(--color-accent)]",
};

export function GateSpineShell({
  activeNav,
  spineEyebrow,
  spineTitle,
  spineChip,
  steps,
  currentStepIndex,
  progressPercent,
  onStepClick,
  spineFooter,
  wide = false,
  children,
}: GateSpineShellProps) {
  const clampedPercent = Math.max(0, Math.min(100, Math.round(progressPercent)));

  return (
    <div className="flex min-h-screen flex-col bg-[var(--color-canvas)] text-[var(--color-ink)] md:flex-row">
      {/* Midnight-indigo icon rail (collapses to bottom tab bar on mobile) */}
      <nav
        aria-label="Primary navigation"
        className="sticky bottom-0 z-30 order-last flex h-[62px] shrink-0 items-center justify-around border-t border-white/10 bg-[var(--color-rail)] px-2 text-[var(--color-rail-muted)] md:top-0 md:order-first md:h-screen md:w-[76px] md:flex-col md:justify-between md:border-t-0 md:px-2 md:py-5"
      >
        <div className="flex w-full items-center justify-around md:w-auto md:flex-col md:gap-2">
          <Link
            href="/"
            aria-label="Kinetix home"
            className="mb-3 hidden h-9 w-9 items-center justify-center rounded-[10px] bg-white/10 transition-colors hover:bg-white/15 md:flex"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5"
              aria-hidden="true"
            >
              <path
                d="M3 3h5v8l8-8h6L12 13l10 8h-7l-7-6v6H3z"
                fill="#FFFFFF"
              />
            </svg>
          </Link>

          {NAV_ITEMS.map(({ key, href, label, Icon }) => {
            const isActive = activeNav === key;
            return (
              <Link
                key={key}
                href={href}
                aria-current={isActive ? "page" : undefined}
                className={`${
                  key === "health" && !isActive ? "hidden md:flex" : "flex"
                } min-w-0 flex-col items-center gap-1 rounded-[10px] px-1.5 py-1.5 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-white sm:px-3 md:w-[58px] md:px-0 md:py-2 ${
                  isActive
                    ? "bg-white/12 text-white"
                    : "text-[var(--color-rail-muted)] hover:bg-white/8 hover:text-white"
                }`}
              >
                <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                <span>{label}</span>
              </Link>
            );
          })}
        </div>

        <div className="hidden md:block">
          <SignOutButton compact />
        </div>
      </nav>

      {/* White progress spine (collapses to 1-line progress header on mobile) */}
      <aside
        aria-label={spineTitle}
        className="w-full shrink-0 border-b border-[var(--color-hairline)] bg-[var(--color-surface)] px-4 py-3 md:sticky md:top-0 md:flex md:h-screen md:w-[268px] md:flex-col md:overflow-y-auto md:border-r md:border-b-0 md:py-5 md:pr-0 md:pl-5"
      >
        {/* Mobile compact progress strip */}
        <div className="md:hidden">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-[13.5px] font-medium text-[var(--color-rail)]">
                {spineTitle}
              </p>
            </div>
            {spineChip ? (
              <span
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${CHIP_TONE_CLASSES[spineChip.tone]}`}
              >
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 rounded-full bg-current"
                />
                {spineChip.label}
              </span>
            ) : (
              <span className="shrink-0 text-xs text-[var(--color-muted)]">
                {clampedPercent}%
              </span>
            )}
          </div>
          <div
            aria-hidden="true"
            className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--color-track)]"
          >
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${clampedPercent}%`,
                backgroundImage:
                  "linear-gradient(90deg, #7FD8D0 0%, #C9B8F0 52%, #5B4FD6 100%)",
              }}
            />
          </div>
        </div>

        {/* Desktop header */}
        <div className="hidden pr-4 pb-4 md:block">
          <p className="truncate text-xs text-[var(--color-muted)]">
            {spineEyebrow}
          </p>
          <div className="mt-1 flex items-center justify-between gap-2">
            <h2 className="text-[15px] font-medium text-[var(--color-rail)]">
              {spineTitle}
            </h2>
          </div>
          {spineChip ? (
            <span
              className={`mt-2 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${CHIP_TONE_CLASSES[spineChip.tone]}`}
            >
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 rounded-full bg-current"
              />
              {spineChip.label}
            </span>
          ) : null}
        </div>

        {/* Desktop vertical step list with 3px silk gradient meter */}
        <ol className="relative hidden space-y-1 md:block">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-3 bottom-3 left-[6.5px] w-[3px] rounded-full bg-[var(--color-track)]"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-3 left-[6.5px] w-[3px] rounded-full transition-all duration-300"
            style={{
              height:
                clampedPercent > 0
                  ? `calc(${clampedPercent}% - 12px)`
                  : "0px",
              backgroundImage:
                "linear-gradient(180deg, #7FD8D0 0%, #C9B8F0 52%, #5B4FD6 100%)",
            }}
          />

          {steps.map((step, index) => {
            const isCurrent = index === currentStepIndex;
            const content = (
              <>
                <span
                  aria-hidden="true"
                  className={`relative z-10 mt-0.5 h-4 w-4 shrink-0 rounded-full border-2 border-white ${
                    step.done
                      ? "bg-[var(--color-accent)] ring-1 ring-[var(--color-accent)]"
                      : "bg-white ring-1 ring-[#D7D9E3]"
                  }`}
                />
                <span className="min-w-0 flex-1 text-left">
                  <span
                    className={`block text-[13px] leading-snug ${
                      isCurrent
                        ? "font-medium text-[var(--color-rail)]"
                        : step.done
                          ? "font-normal text-[var(--color-ink)]"
                          : "font-normal text-[var(--color-muted)]"
                    }`}
                  >
                    {step.label}
                  </span>
                  {step.detail ? (
                    <span className="mt-0.5 block truncate text-[11.5px] text-[var(--color-muted)]">
                      {step.detail}
                    </span>
                  ) : null}
                </span>
              </>
            );

            return (
              <li
                key={step.id}
                className={`relative rounded-l-lg transition-colors ${
                  isCurrent ? "bg-[var(--color-accent-soft)]" : ""
                }`}
              >
                {onStepClick ? (
                  <button
                    type="button"
                    onClick={() => onStepClick(index)}
                    aria-current={isCurrent ? "step" : undefined}
                    className="flex w-full items-start gap-2.5 py-2 pr-3.5 pl-0 text-left hover:bg-[var(--color-canvas)]/70 focus-visible:outline-2 focus-visible:outline-[var(--color-accent)]"
                  >
                    {content}
                  </button>
                ) : (
                  <div
                    aria-current={isCurrent ? "step" : undefined}
                    className="flex items-start gap-2.5 py-2 pr-3.5 pl-0"
                  >
                    {content}
                  </div>
                )}
              </li>
            );
          })}
        </ol>

        {spineFooter ? (
          <div className="mt-4 hidden pr-4 md:block">{spineFooter}</div>
        ) : null}
      </aside>

      {/* Main work area */}
      <main className="min-w-0 flex-1 px-4 py-5 sm:px-7 sm:py-7">
        <div className={`mx-auto ${wide ? "max-w-[1180px]" : "max-w-4xl"}`}>
          {children}
        </div>
      </main>
    </div>
  );
}
