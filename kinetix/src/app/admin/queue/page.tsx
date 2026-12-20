import { redirect } from "next/navigation";
import { AdminQueueWorkbench } from "@/components/admin/admin-queue-workbench";
import { getCurrentSession } from "@/server/auth-service";
import { listAdminVerificationQueue } from "@/server/verification-service";

export const dynamic = "force-dynamic";

export default async function AdminQueuePage() {
  const activeSession = await getCurrentSession();
  if (!activeSession || !activeSession.account.isAdmin) {
    redirect("/signin");
  }

  const { account } = activeSession;
  const initialQueue = await listAdminVerificationQueue(account.id);

  return (
    <AdminQueueWorkbench
      initialQueue={initialQueue}
      adminName={account.displayName}
      adminEmail={account.email}
    />
  );
}
