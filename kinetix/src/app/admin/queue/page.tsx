import { redirect } from "next/navigation";
import { AdminQueueWorkbench } from "@/components/admin/admin-queue-workbench";
import { getCurrentSession } from "@/server/auth-service";
import { listHeldPrdScreenings } from "@/server/publication-service";
import { listAdminVerificationQueue } from "@/server/verification-service";

export const dynamic = "force-dynamic";

export default async function AdminQueuePage() {
  const activeSession = await getCurrentSession();
  if (!activeSession || !activeSession.account.isAdmin) {
    redirect("/signin");
  }

  const { account } = activeSession;
  const [verificationQueue, heldScreenings] = await Promise.all([
    listAdminVerificationQueue(account.id),
    listHeldPrdScreenings(account.id),
  ]);

  const initialQueue = {
    ...verificationQueue,
    heldScreenings,
    counts: {
      ...verificationQueue.counts,
      heldScreenings: heldScreenings.length,
      totalPending: verificationQueue.counts.totalPending + heldScreenings.length,
    },
  };

  return (
    <AdminQueueWorkbench
      initialQueue={initialQueue}
      adminName={account.displayName}
      adminEmail={account.email}
    />
  );
}
