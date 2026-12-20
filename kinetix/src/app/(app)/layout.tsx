import { Bell, LogOut } from "lucide-react";
import Link from "next/link";
import { signOut, switchRole } from "@/app/actions";
import { MobileNav, Sidebar, type NavRole } from "@/components/nav";
import { Avatar } from "@/components/system";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { requireAccount } from "@/lib/session";
import { db } from "@/server/infra/db";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const a = await requireAccount();
  const role: NavRole = a.isAdmin ? "Admin" : a.activeRole ?? (a.freelancerProfile ? "Freelancer" : "Client");
  const other = role === "Client" ? "Freelancer" : "Client";
  const canSwitch = !a.isAdmin && a.clientProfile?.activatedAt && a.freelancerProfile?.activatedAt;
  const unread = await db.notification.count({ where: { accountId: a.id, readAt: null } });
  const person = (
    <>
      <div className="flex min-w-0 items-center gap-2.5 px-3">
        <Avatar name={a.displayName} size={32} />
        <span className="min-w-0">
          <strong className="block truncate text-sm font-medium">{a.displayName}</strong>
          <small className="block text-xs text-muted-foreground">{a.isAdmin ? "Administrator" : a.emailConfirmedAt ? `${role}, email confirmed` : "Email not confirmed"}</small>
        </span>
      </div>
      <form action={signOut}><Button type="submit" variant="ghost" className="mt-2 w-full justify-start px-3 text-muted-foreground"><LogOut className="size-4" />Sign out</Button></form>
    </>
  );
  return (
    <div className="flex min-h-dvh">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-card focus:p-3">Skip to content</a>
      <Sidebar role={role}>{person}</Sidebar>
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/95 px-3 sm:px-6">
          <MobileNav role={role}>{person}</MobileNav>
          <span className="text-sm text-muted-foreground"><span className="hidden sm:inline">{role} workspace</span></span>
          <div className="ml-auto flex items-center gap-1">
            {canSwitch && <form action={switchRole}><input type="hidden" name="role" value={other} /><Button type="submit" variant="outline" size="sm">Switch to {other}</Button></form>}
            <ThemeToggle />
            <Link href="/notifications" aria-label={`Notifications, ${unread} unread`} className="relative grid size-10 place-items-center rounded-lg text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground">
              <Bell className="size-[18px]" aria-hidden="true" />
              {unread > 0 && <span className="absolute top-1 right-1 grid h-4 min-w-4 place-items-center rounded-full bg-lime px-1 font-mono text-[10px] font-semibold text-lime-ink">{unread > 99 ? "99+" : unread}</span>}
            </Link>
          </div>
        </header>
        <main id="main" className="mx-auto max-w-[1320px] px-4 py-7 sm:px-8">{children}</main>
      </div>
    </div>
  );
}
