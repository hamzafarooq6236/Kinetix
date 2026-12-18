import { Bell, LogOut } from "lucide-react";
import Link from "next/link";
import { signOut, switchRole } from "@/app/actions";
import { MobileNav, Sidebar, type NavRole } from "@/components/nav";
import { Button, buttonVariants } from "@/components/ui/button";
import { initials } from "@/lib/format";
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
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#cfe2d9] text-[13px] font-bold text-[#214f42]" aria-hidden="true">{initials(a.displayName)}</span>
        <span className="min-w-0">
          <strong className="block truncate text-sm">{a.displayName}</strong>
          <small className="block text-xs text-muted-foreground">{a.isAdmin ? "Administrator" : a.emailConfirmedAt ? "Email confirmed" : "Email not confirmed"}</small>
        </span>
      </div>
      <form action={signOut}><Button type="submit" variant="ghost" className="mt-2 w-full justify-start px-2 text-muted-foreground"><LogOut className="size-4" />Sign out</Button></form>
    </>
  );
  return (
    <div className="flex min-h-dvh">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:z-50 focus:bg-card focus:p-3">Skip to content</a>
      <Sidebar role={role}>{person}</Sidebar>
      <div className="min-w-0 flex-1">
        <header className="flex h-[68px] items-center gap-3 border-b bg-card px-4 sm:px-7">
          <MobileNav role={role}>{person}</MobileNav>
          <span className="hidden text-sm font-semibold sm:block">{role} workspace</span>
          <div className="ml-auto flex items-center gap-2">
            {canSwitch && <form action={switchRole}><input type="hidden" name="role" value={other} /><Button type="submit" variant="outline">Switch to {other}</Button></form>}
            <Link href="/notifications" aria-label={`Notifications, ${unread} unread`} className={`${buttonVariants({ variant: "outline", size: "icon" })} relative`}>
              <Bell className="size-5" />
              {unread > 0 && <span className="absolute -top-1.5 -right-1.5 grid min-w-5 place-items-center rounded-full bg-primary px-1 text-[11px] font-bold text-white">{unread > 99 ? "99+" : unread}</span>}
            </Link>
          </div>
        </header>
        <main id="main" className="mx-auto max-w-[1280px] px-4 py-6 sm:px-7">{children}</main>
      </div>
    </div>
  );
}
