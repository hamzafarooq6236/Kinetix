"use client";
import { Bot, Compass, FilePlus2, Inbox, KanbanSquare, LayoutDashboard, Menu, MessagesSquare, Settings, ShieldCheck, UserCheck, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

const LINKS = {
  Client: [["/dashboard", "Dashboard", LayoutDashboard], ["/projects/new", "Post a project", FilePlus2], ["/workspace/campus-portal", "Workspace", KanbanSquare], ["/discover", "Discover talent", Compass], ["/messages", "Messages", MessagesSquare], ["/settings", "Settings", Settings], ["/profile", "Profile and roles", UserRound]],
  Freelancer: [["/dashboard", "Dashboard", LayoutDashboard], ["/opportunities", "Opportunities", Inbox], ["/workspace/campus-portal", "Workspace", KanbanSquare], ["/passport", "Your Passport", ShieldCheck], ["/discover", "Discover", Compass], ["/messages", "Messages", MessagesSquare], ["/settings", "Settings", Settings], ["/profile", "Profile and roles", UserRound]],
  Admin: [["/admin/queue", "Review queues", UserCheck], ["/admin/ai", "AI and audit", Bot]],
} as const;
export type NavRole = keyof typeof LINKS;

function Links({ role, onNavigate }: { role: NavRole; onNavigate?: () => void }) {
  const path = usePathname();
  // A real project has no entry of its own. It belongs to the Client's dashboard.
  const current = path.startsWith("/projects/") && path !== "/projects/new" ? "/dashboard" : path;
  return (
    <nav aria-label="Main" className="grid gap-0.5">
      {LINKS[role].map(([href, label, Icon]) => {
        const active = current === href || current.startsWith(`${href}/`) || (href.startsWith("/workspace") && current.startsWith("/workspace"));
        return (
          <Link key={href} href={href} onClick={onNavigate} aria-current={active ? "page" : undefined}
            className={cn("flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors duration-150", active ? "bg-card text-foreground shadow-[0_1px_0_0_var(--border),0_0_0_1px_var(--border)]" : "text-muted-foreground hover:bg-muted hover:text-foreground")}>
            <Icon className="size-[18px] shrink-0" aria-hidden="true" />{label}
          </Link>
        );
      })}
    </nav>
  );
}

export function Sidebar({ role, children }: { role: NavRole; children: ReactNode }) {
  return (
    <aside className="sticky top-0 hidden h-dvh w-[240px] shrink-0 flex-col overflow-y-auto border-r bg-sidebar px-3 py-5 md:flex">
      <Link href="/dashboard" className="mb-6 px-3" aria-label="Kinetix dashboard"><Brand /></Link>
      <Links role={role} />
      <div className="mt-auto border-t pt-4">{children}</div>
    </aside>
  );
}

export function MobileNav({ role, children }: { role: NavRole; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger render={<Button variant="ghost" size="icon" className="md:hidden" aria-label="Open menu" />}><Menu className="size-5" /></SheetTrigger>
      <SheetContent side="left" className="w-[264px] bg-sidebar px-3 py-5">
        <SheetTitle className="mb-4 px-3"><Brand /></SheetTitle>
        <Links role={role} onNavigate={() => setOpen(false)} />
        <div className="mt-auto border-t pt-4">{children}</div>
      </SheetContent>
    </Sheet>
  );
}
