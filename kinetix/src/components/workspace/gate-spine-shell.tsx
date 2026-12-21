"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import {
  BadgeCheck,
  ClipboardCheck,
  FolderKanban,
  LayoutDashboard,
  ScrollText,
  ShieldCheck,
  UserCog,
} from "lucide-react";
import { SignOutButton } from "@/components/auth/sign-out-button";

export type WorkspaceNavKey =
  | "home"
  | "onboarding"
  | "projects"
  | "verify"
  | "passport"
  | "profile"
  | "health";

export interface GateSpineStep {
  id: string;
  label: string;
  detail?: string;
  done: boolean;
  /** Optional node state: "done" (filled violet), "warn" (amber), or "open" (hollow). */
  status?: "done" | "warn" | "open";
  /** Optional subtle inline qualifier (e.g. "Optional"). */
  badge?: string;
  href?: string;
}

export interface GateSpineChip {
  label: string;
  tone: "neutral" | "ok" | "warn" | "fail" | "accent";
}

export interface GateSpineShellProps {
  activeNav: WorkspaceNavKey;
  isAdmin?: boolean;
  spineEyebrow: string;
  spineTitle: string;
  spineChip?: GateSpineChip;
  steps: readonly GateSpineStep[];
  currentStepIndex: number;
  progressPercent: number;
  onStepClick?: (stepIndex: number) => void;
  spineFooter?: ReactNode;
  /** Uses tighter vertical density in the spine (e.g. 20-item PRD readiness list). */
  compact?: boolean;
  /** Widens the work area (e.g. ScopeScribe canvas + a right rail column). */
  wide?: boolean;
  children: ReactNode;
}

interface NavItemConfig {
  key: WorkspaceNavKey;
  href: string;
  label: string;
  Icon: typeof LayoutDashboard;
}

const MARKETPLACE_NAV_ITEMS: readonly NavItemConfig[] = [
  { key: "home", href: "/dashboard", label: "Home", Icon: LayoutDashboard },
  { key: "onboarding", href: "/onboarding", label: "Setup", Icon: ClipboardCheck },
  { key: "projects", href: "/projects", label: "Projects", Icon: FolderKanban },
  { key: "verify", href: "/verification", label: "Verify", Icon: ShieldCheck },
  { key: "passport", href: "/passport", label: "Passport", Icon: BadgeCheck },
  { key: "profile", href: "/profile", label: "Profile", Icon: UserCog },
];

const ADMIN_NAV_ITEMS: readonly NavItemConfig[] = [
  { key: "home", href: "/admin/queue", label: "Queue", Icon: ClipboardCheck },
  { key: "verify", href: "/admin/audit", label: "Audit", Icon: ScrollText },
  { key: "profile", href: "/profile", label: "Profile", Icon: UserCog },
];

const CHIP_TONE_CLASSES: Record<GateSpineChip["tone"], string> = {
  neutral: "bg-[#F0F1F5] text-[var(--color-slate)]",
  ok: "bg-[var(--color-ok-surface)] text-[var(--color-ok)]",
  warn: "bg-[var(--color-warn-surface)] text-[var(--color-warn)]",
  fail: "bg-[var(--color-fail-surface)] text-[var(--color-fail)]",
  accent: "bg-[var(--color-accent-soft)] text-[var(--color-accent-ink)]",
};

export function GateSpineShell({
  activeNav,
  isAdmin = false,
  spineEyebrow,
  spineTitle,
  spineChip,
  steps,
  currentStepIndex,
  progressPercent,
  onStepClick,
  spineFooter,
  compact = false,
  wide = false,
  children,
}: GateSpineShellProps) {
  const clampedPercent = Math.max(0, Math.min(100, Math.round(progressPercent)));
  const navItems = isAdmin ? ADMIN_NAV_ITEMS : MARKETPLACE_NAV_ITEMS;

  return (
    <div className="flex min-h-screen flex-col bg-[var(--color-canvas)] text-[var(--color-ink)] md:flex-row">
      <a href="#workspace-main" className="skip-link">
        Skip to main content
      </a>

      {/* Midnight-indigo icon rail (bottom tab bar on phones) */}
      <nav
        aria-label={isAdmin ? "Admin workspace" : "Workspace"}
        data-surface="rail"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-[var(--color-rail)] px-1 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom,0px))] text-[var(--color-rail-muted)] md:sticky md:top-0 md:inset-auto md:flex md:h-screen md:w-[76px] md:shrink-0 md:flex-col md:justify-between md:border-t-0 md:px-2 md:py-5"
      >
        <div
          className={`grid w-full items-center gap-0.5 md:flex md:w-auto md:flex-col md:gap-2 ${
            isAdmin ? "grid-cols-3" : "grid-cols-5"
          }`}
        >
          <Link
            href={isAdmin ? "/admin/queue" : "/"}
            aria-label={isAdmin ? "Kinetix Admin queue" : "Kinetix home"}
            className="mb-3 hidden h-10 w-10 items-center justify-center rounded-[10px] bg-white/10 transition-colors hover:bg-white/15 md:flex"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
              <path
                d="M3 3h5v8l8-8h6L12 13l10 8h-7l-7-6v6H3z"
                fill="#FFFFFF"
              />
            </svg>
          </Link>

          {navItems.map(({ key, href, label, Icon }) => {
            const isActive = activeNav === key;
            return (
              <Link
                key={key}
                href={href}
                aria-current={isActive ? "page" : undefined}
                className={`flex min-h-[48px] min-w-0 flex-col items-center justify-center gap-1 rounded-[10px] px-0.5 py-1.5 text-[10.5px] leading-tight font-medium transition-colors md:w-[58px] md:px-0 md:py-2 ${
                  isActive
                    ? "bg-white/14 text-white"
                    : "text-[var(--color-rail-muted)] hover:bg-white/10 hover:text-white"
                }`}
              >
                <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                <span className="max-w-full truncate">{label}</span>
              </Link>
            );
          })}
        </div>

        <div className="hidden md:flex md:justify-center">
          <SignOutButton compact />
        </div>
      </nav>

      {/* White gate spine (compact 1-line progress header on phones) */}
      <aside
        aria-label={spineTitle}
        className="w-full shrink-0 border-b border-[var(--color-hairline)] bg-[var(--color-surface)] px-4 py-3 md:sticky md:top-0 md:flex md:h-screen md:w-[268px] md:flex-col md:overflow-y-auto md:border-r md:border-b-0 md:py-5 md:pr-0 md:pl-3"
      >
        {/* Mobile 1-line progress header */}
        <div className="md:hidden">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13.5px] font-medium text-[var(--color-ink)] tabular-nums">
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
              <span className="shrink-0 text-xs text-[var(--color-muted)] tabular-nums">
                {clampedPercent}%
              </span>
            )}
          </div>
          {steps.length === 20 ? (
            <div
              role="progressbar"
              aria-label={spineTitle}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={clampedPercent}
              className="mt-2.5 grid grid-cols-[repeat(20,minmax(0,1fr))] gap-[3px]"
            >
              {steps.map((step, index) => {
                const stepStatus = step.status ?? (step.done ? "done" : "open");
                return (
                  <span
                    key={step.id}
                    aria-hidden="true"
                    className={`h-2 rounded-[2px] ${
                      stepStatus === "warn"
                        ? "bg-[var(--color-warn-surface)] ring-1 ring-[#E9C67A]"
                        : stepStatus === "open"
                          ? "bg-[#E3E4EC]"
                          : ""
                    }`}
                    style={
                      stepStatus === "done"
                        ? {
                            backgroundImage:
                              "linear-gradient(90deg, #7FD8D0 0%, #C9B8F0 52%, #5B4FD6 100%)",
                            backgroundSize: "2000% 100%",
                            backgroundPosition: `${(index / 19) * 100}% 0`,
                          }
                        : undefined
                    }
                  />
                );
              })}
            </div>
          ) : (
            <div
              role="progressbar"
              aria-label={spineTitle}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={clampedPercent}
              className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--color-track)]"
            >
              <div
                className="h-full rounded-full transition-[width] duration-300"
                style={{
                  width: `${clampedPercent}%`,
                  backgroundImage:
                    "linear-gradient(90deg, #7FD8D0 0%, #C9B8F0 52%, #5B4FD6 100%)",
                }}
              />
            </div>
          )}
        </div>

        {/* Desktop spine header */}
        <div className="hidden pr-4 pb-4 pl-2 md:block">
          <h2 className="text-[15px] font-medium text-[var(--color-ink)] tabular-nums">
            {spineTitle}
          </h2>
          <p className="mt-0.5 truncate text-xs text-[var(--color-muted)]">
            {spineEyebrow}
          </p>
          {spineChip ? (
            <span
              className={`mt-2.5 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${CHIP_TONE_CLASSES[spineChip.tone]}`}
            >
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 rounded-full bg-current"
              />
              {spineChip.label}
            </span>
          ) : null}
        </div>

        {/* Desktop vertical step list with 3px silk gradient thread */}
        <ol className={`relative hidden md:block ${compact ? "space-y-0.5" : "space-y-1"}`}>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-3.5 bottom-3.5 left-[14.5px] w-[3px] overflow-hidden rounded-full bg-[var(--color-track)]"
          >
            <span
              className="block w-full rounded-full transition-[height] duration-300"
              style={{
                height: `${clampedPercent}%`,
                backgroundImage:
                  "linear-gradient(180deg, #7FD8D0 0%, #C9B8F0 52%, #5B4FD6 100%)",
              }}
            />
          </span>

          {steps.map((step, index) => {
            const isCurrent = index === currentStepIndex;
            const stepStatus = step.status ?? (step.done ? "done" : "open");
            const nodeClass =
              stepStatus === "done"
                ? "bg-[var(--color-accent)] ring-1 ring-[var(--color-accent)]"
                : stepStatus === "warn"
                  ? "bg-[var(--color-warn-surface)] ring-1 ring-[var(--color-warn)]"
                  : "bg-white ring-1 ring-[var(--color-line-strong)]";
            const rowPadClass = compact ? "min-h-[30px] py-1 pr-3 pl-2" : "min-h-[38px] py-2 pr-3.5 pl-2";
            const content = (
              <>
                <span
                  aria-hidden="true"
                  className={`relative z-10 mt-0.5 h-4 w-4 shrink-0 rounded-full border-2 border-white ${nodeClass}`}
                />
                <span className="min-w-0 flex-1 text-left">
                  <span className="flex items-center justify-between gap-1.5">
                    <span
                      className={`block truncate text-[12.5px] leading-snug ${
                        isCurrent
                          ? "font-medium text-[var(--color-ink)]"
                          : stepStatus === "done"
                            ? "font-normal text-[var(--color-ink)]"
                            : stepStatus === "warn"
                              ? "font-medium text-[var(--color-warn)]"
                              : "font-normal text-[var(--color-muted)]"
                      }`}
                    >
                      {step.label}
                    </span>
                    {step.badge ? (
                      <span className="shrink-0 text-[10.5px] text-[var(--color-muted)]">
                        {step.badge}
                      </span>
                    ) : null}
                  </span>
                  {step.detail ? (
                    <span className="mt-0.5 block truncate text-[11px] text-[var(--color-muted)]">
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
                    className={`flex w-full items-start gap-2.5 rounded-l-lg text-left transition-colors hover:bg-[var(--color-canvas)]/70 ${rowPadClass}`}
                  >
                    {content}
                  </button>
                ) : step.href ? (
                  step.href.startsWith("#") ? (
                    <a
                      href={step.href}
                      aria-current={isCurrent ? "step" : undefined}
                      className={`flex w-full items-start gap-2.5 rounded-l-lg text-left transition-colors hover:bg-[var(--color-canvas)]/70 ${rowPadClass}`}
                    >
                      {content}
                    </a>
                  ) : (
                    <Link
                      href={step.href}
                      aria-current={isCurrent ? "step" : undefined}
                      className={`flex w-full items-start gap-2.5 rounded-l-lg text-left transition-colors hover:bg-[var(--color-canvas)]/70 ${rowPadClass}`}
                    >
                      {content}
                    </Link>
                  )
                ) : (
                  <div
                    aria-current={isCurrent ? "step" : undefined}
                    className={`flex items-start gap-2.5 ${compact ? "py-1 pr-3 pl-2" : "py-2 pr-3.5 pl-2"}`}
                  >
                    {content}
                  </div>
                )}
              </li>
            );
          })}
        </ol>

        {spineFooter ? (
          <div className="mt-4 hidden pr-4 pl-2 md:block">{spineFooter}</div>
        ) : null}
      </aside>

      {/* Main work area */}
      <main
        id="workspace-main"
        tabIndex={-1}
        className="min-w-0 flex-1 px-4 pt-5 pb-[calc(88px+env(safe-area-inset-bottom,0px))] sm:px-7 sm:pt-7 md:pb-8"
      >
        <div className={`mx-auto ${wide ? "max-w-[1180px]" : "max-w-4xl"}`}>{children}</div>
      </main>
    </div>
  );
}
