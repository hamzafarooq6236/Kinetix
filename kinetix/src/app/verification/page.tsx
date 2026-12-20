import { redirect } from "next/navigation";
import { VerificationWorkspace } from "@/components/verification/verification-workspace";
import { getCurrentSession } from "@/server/auth-service";
import { listAccountNotifications } from "@/server/notification-service";
import { listOwnerVerificationState } from "@/server/verification-service";

export const dynamic = "force-dynamic";

export default async function VerificationPage() {
  const activeSession = await getCurrentSession();
  if (!activeSession) {
    redirect("/signin?next=/verification");
  }
  if (activeSession.account.isAdmin) {
    redirect("/admin/queue");
  }

  const [initialState, initialNotifications] = await Promise.all([
    listOwnerVerificationState(activeSession.account.id),
    listAccountNotifications(activeSession.account.id, { limit: 15 }),
  ]);

  return (
    <VerificationWorkspace
      initialState={initialState}
      initialNotifications={initialNotifications}
    />
  );
}
