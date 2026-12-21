import { redirect } from "next/navigation";
import { AdminNav } from "@/components/admin/admin-nav";
import { getCurrentSession } from "@/server/auth-service";

export const dynamic = "force-dynamic";

export default async function AdminLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const activeSession = await getCurrentSession();
  if (!activeSession) {
    redirect("/signin");
  }

  const { account } = activeSession;
  const isIsolatedAdmin =
    account.isAdmin &&
    account.activeRole === null &&
    account.clientProfileStatus === null &&
    account.freelancerProfileStatus === null;

  if (!isIsolatedAdmin) {
    redirect("/dashboard");
  }

  return (
    <div className="flex min-h-screen flex-col bg-[var(--color-canvas)] text-[var(--color-ink)] md:flex-row">
      <a href="#admin-main" className="skip-link">
        Skip to main content
      </a>
      <AdminNav />
      <div className="flex min-w-0 flex-1 flex-col md:flex-row">{children}</div>
    </div>
  );
}
