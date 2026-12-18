"use client";
import { Bot, ClipboardList, Compass, LayoutDashboard, Menu, ShieldCheck, UserCheck, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

const LINKS = {
  Client: [["/dashboard", "Projects", ClipboardList], ["/profile", "Profile and roles", UserRound]],
  Freelancer: [["/dashboard", "Dashboard", LayoutDashboard], ["/opportunities", "Opportunities", Compass], ["/passport", "Your Passport", ShieldCheck], ["/profile", "Profile and roles", UserRound]],
  Admin: [["/admin/queue", "Review queues", UserCheck], ["/admin/ai", "AI and audit", Bot]],
} as const;
export type NavRole = keyof typeof LINKS;

function Links({ role, onNavigate }: { role: NavRole; onNavigate?: () => void }) {
  const path = usePathname();
  // A project has no sidebar entry of its own. It belongs to the Client's project list.
  const current = path.startsWith("/projects") ? "/dashboard" : path;
  return (
    <nav aria-label="Main" className="grid gap-1">
      {LINKS[role].map(([href, label, Icon]) => {
        const active = current === href || current.startsWith(`${href}/`);
        return (
          <Link key={href} href={href} onClick={onNavigate} aria-current={active ? "page" : undefined}
            className={`flex min-h-[46px] items-center gap-3 rounded-md px-3 text-sm font-semibold ${active ? "bg-[#d5e7df] text-secondary-foreground" : "text-muted-foreground hover:bg-secondary"}`}>
            <Icon className="size-5 shrink-0" aria-hidden="true" />{label}
          </Link>
        );
      })}
    </nav>
  );
}

export function Sidebar({ role, children }: { role: NavRole; children: ReactNode }) {
  return (
    <aside className="sticky top-0 hidden h-dvh w-[212px] shrink-0 flex-col overflow-y-auto border-r bg-sidebar px-4 py-7 md:flex">
      <Link href="/dashboard" className="mb-8 px-2" aria-label="Kinetix dashboard"><Brand /></Link>
      <Links role={role} />
      <div className="mt-auto border-t pt-4">{children}</div>
    </aside>
  );
}

export function MobileNav({ role, children }: { role: NavRole; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger render={<Button variant="outline" size="icon" className="md:hidden" aria-label="Open menu" />}><Menu className="size-5" /></SheetTrigger>
      <SheetContent side="left" className="w-[250px] bg-sidebar px-4 py-7">
        <SheetTitle className="mb-6 px-2"><Brand /></SheetTitle>
        <Links role={role} onNavigate={() => setOpen(false)} />
        <div className="mt-auto border-t pt-4">{children}</div>
      </SheetContent>
    </Sheet>
  );
}
