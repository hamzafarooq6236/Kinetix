import { notFound, redirect } from "next/navigation";
import { BudgetRealismIndicator } from "@/components/scopescribe/budget-realism-indicator";
import { PublicationBanner } from "@/components/scopescribe/publication-banner";
import { ScopeScribeRail } from "@/components/scopescribe/scopescribe-rail";
import { ScopeScribeStudio } from "@/components/scopescribe/scopescribe-studio";
import { getCurrentSession } from "@/server/auth-service";
import { getBudgetRealism } from "@/server/budget-realism-service";
import { getPrdReadiness } from "@/server/clarity-service";
import { verifyCanCreateOrPublishPrd } from "@/server/onboarding-service";
import { getProjectPublicationState } from "@/server/publication-service";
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
  const [gate, initialBudgetRealism, readiness, conversation, initialPublication] = await Promise.all([
    verifyCanCreateOrPublishPrd(accountId),
    getBudgetRealism(id, { accountId }),
    getPrdReadiness(id, { accountId }),
    getScopeScribeConversation(accountId, studio.project.id),
    getProjectPublicationState(id, { accountId }),
  ]);

  return (
    <ScopeScribeStudio
      initialStudio={studio}
      initialReadiness={readiness}
      canEdit={gate.allowed}
      lockedReason={gate.allowed ? null : gate.message}
      banner={
        <PublicationBanner
          projectId={studio.project.id}
          initialPublication={initialPublication}
          canEdit={gate.allowed}
        />
      }
      indicators={
        <BudgetRealismIndicator
          projectId={id}
          initialAssessment={initialBudgetRealism}
          canEdit={gate.allowed}
        />
      }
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
