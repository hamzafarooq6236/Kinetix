import { redirect } from "next/navigation";
import { AiRegistryConsole } from "@/components/admin/ai-registry-console";
import { getAiRegistry } from "@/server/ai-admin-service";
import { getCurrentSession } from "@/server/auth-service";
import { AI_CONFIG_REASON_MIN_LENGTH } from "@/server/rules/ai-admin";

export const dynamic = "force-dynamic";

export default async function AdminAiRegistryPage() {
  const activeSession = await getCurrentSession();
  if (!activeSession || !activeSession.account.isAdmin) {
    redirect("/signin");
  }

  const registry = await getAiRegistry(activeSession.account.id);
  return <AiRegistryConsole initialRegistry={registry} reasonMinLength={AI_CONFIG_REASON_MIN_LENGTH} />;
}
