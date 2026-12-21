"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, ClipboardCheck, Cpu, ScrollText } from "lucide-react";
import { SignOutButton } from "@/components/auth/sign-out-button";

const NAV_ITEMS = [
  {
    href: "/admin/queue",
    label: "Queue",
    icon: ClipboardCheck,
  },
  {
    href: "/admin/ai",
    label: "AI",
    icon: Cpu,
  },
  {
    href: "/admin/audit",
    label: "Audit",
    icon: ScrollText,
  },
  {
    href: "/health",
    label: "Health",
    icon: Activity,
  },
] as const;

/**
 * Midnight-indigo Admin icon rail: a 76px sticky column from `md` up and a
 * fixed bottom tab bar on phones, matching the marketplace GateSpineShell rail.
 */
export function AdminNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Admin workspace"
      data-surface="rail"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-[var(--color-rail)] px-1 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom,0px))] text-[var(--color-rail-muted)] md:sticky md:top-0 md:inset-auto md:flex md:h-screen md:w-[76px] md:shrink-0 md:flex-col md:justify-between md:border-t-0 md:px-2 md:py-5"
    >
      <div className="grid w-full grid-cols-4 items-center gap-0.5 md:flex md:w-auto md:flex-col md:gap-2">
        <Link
          href="/admin/queue"
          aria-label="Kinetix Admin queue"
          className="mb-3 hidden h-10 w-10 items-center justify-center rounded-[10px] bg-white/10 transition-colors hover:bg-white/15 md:flex"
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
            <path d="M3 3h5v8l8-8h6L12 13l10 8h-7l-7-6v6H3z" fill="#FFFFFF" />
          </svg>
        </Link>

        {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-[48px] min-w-0 flex-col items-center justify-center gap-1 rounded-[10px] px-0.5 py-1.5 text-[10.5px] leading-tight font-medium transition-colors md:w-[58px] md:px-0 md:py-2 ${
                active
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
  );
}
