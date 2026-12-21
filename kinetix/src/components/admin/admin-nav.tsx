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

export function AdminNav() {
  const pathname = usePathname();

  return (
    <aside
      aria-label="Admin navigation"
      className="order-last flex shrink-0 items-center justify-around bg-[var(--color-rail)] px-3 py-2.5 text-[var(--color-rail-muted)] md:order-first md:w-[76px] md:flex-col md:justify-between md:px-2 md:py-5"
    >
      <div className="flex items-center gap-4 md:flex-col md:gap-5">
        <Link
          href="/admin/queue"
          aria-label="Kinetix Admin Control Tower"
          className="hidden h-9 w-9 items-center justify-center rounded-lg bg-white/10 text-xs font-medium tracking-widest text-white md:flex"
        >
          KX
        </Link>

        {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
          const active =
            pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={
                active
                  ? "flex flex-col items-center gap-1 rounded-lg bg-white/14 px-2.5 py-2 text-[11px] font-medium text-white"
                  : "flex flex-col items-center gap-1 rounded-lg px-2.5 py-2 text-[11px] transition-colors hover:bg-white/10 hover:text-white"
              }
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{label}</span>
            </Link>
          );
        })}
      </div>

      <div className="hidden md:block">
        <SignOutButton compact />
      </div>
    </aside>
  );
}
