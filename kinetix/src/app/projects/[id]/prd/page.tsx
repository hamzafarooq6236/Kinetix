import { notFound, redirect } from "next/navigation";
import { ScopeScribeRail } from "@/components/scopescribe/scopescribe-rail";
import { ScopeScribeStudio } from "@/components/scopescribe/scopescribe-studio";
import { getCurrentSession } from "@/server/auth-service";
import { verifyCanCreateOrPublishPrd } from "@/server/onboarding-service";
import { getScopeScribeConversation } from "@/server/scopescribe-chat-service";
import { ScopingServiceError, getProjectStudio } from "@/server/scoping-service";

export const dynamic = "force-dynamic";

/**
 * ScopeScribe Studio. Later tickets attach through the Studio slots:
 * `banner` (#16 screening remediation), `indicators` (#14/#15 badges) and `rail` (#13 AG-01 chat).
 */
export default async function ProjectPrdPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const activeSession = await getCurrentSession();
  if (!activeSession) {
    redirect(`/signin?next=${encodeURIComponent(`/projects/${id}/prd`)}`);
  }
  if (activeSession.account.isAdmin) {
    redirect("/admin/queue");
  }

  const accountId = activeSession.account.id;
  let studio;
  try {
    studio = await getProjectStudio(accountId, id);
  } catch (error) {
    if (error instanceof ScopingServiceError && error.code === "PROJECT_NOT_FOUND") {
      notFound();
    }
    throw error;
  }
  const [gate, conversation] = await Promise.all([
    verifyCanCreateOrPublishPrd(accountId),
    getScopeScribeConversation(accountId, studio.project.id),
  ]);

  return (
    <ScopeScribeStudio
      initialStudio={studio}
      canEdit={gate.allowed}
      lockedReason={gate.allowed ? null : gate.message}
      rail={
        <ScopeScribeRail
          projectId={studio.project.id}
          initialConversation={conversation}
          canEdit={gate.allowed}
        />
      }
    />
  );
}
