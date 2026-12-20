import { redirect } from "next/navigation";
import { OnboardingWizard } from "@/components/onboarding/onboarding-wizard";
import { getCurrentSession } from "@/server/auth-service";
import { getOnboardingState } from "@/server/onboarding-service";

export const dynamic = "force-dynamic";

interface OnboardingPageProps {
  searchParams: Promise<{ role?: string }>;
}

export default async function OnboardingPage({
  searchParams,
}: OnboardingPageProps) {
  const activeSession = await getCurrentSession();
  if (!activeSession) {
    redirect("/signin?next=/onboarding");
  }

  if (activeSession.account.isAdmin) {
    redirect("/admin/queue");
  }

  const resolvedParams = await searchParams;
  const requestedRole =
    resolvedParams.role === "Client" || resolvedParams.role === "Freelancer"
      ? resolvedParams.role
      : undefined;

  const onboardingState = await getOnboardingState(
    activeSession.account.id,
    requestedRole,
  );

  return <OnboardingWizard initialState={onboardingState} />;
}
