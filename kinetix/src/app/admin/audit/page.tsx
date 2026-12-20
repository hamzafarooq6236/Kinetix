import { redirect } from "next/navigation";
import { AuditLogViewer } from "@/components/admin/audit-log-viewer";
import { getCurrentSession } from "@/server/auth-service";

export const dynamic = "force-dynamic";

export default async function AdminAuditPage() {
  const activeSession = await getCurrentSession();
  if (!activeSession || !activeSession.account.isAdmin) {
    redirect("/signin");
  }

  return <AuditLogViewer adminEmail={activeSession.account.email} />;
}
