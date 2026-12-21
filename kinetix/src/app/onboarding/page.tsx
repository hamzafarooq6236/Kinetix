import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { OnboardingWizard } from "@/components/onboarding/onboarding-wizard";
import { getCurrentSession } from "@/server/auth-service";
import { getOnboardingState } from "@/server/onboarding-service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Onboarding · Kinetix",
};

interface OnboardingPageProps {
  searchParams: Promise<{ role?: string }>;
}

export default async function OnboardingPage({
  searchParams,
}: OnboardingPageProps) {
  const resolvedParams = await searchParams;
  const requestedRole =
    resolvedParams.role === "Client" || resolvedParams.role === "Freelancer"
      ? resolvedParams.role
      : undefined;

  const activeSession = await getCurrentSession();
  if (!activeSession) {
    const nextPath = requestedRole
      ? `/onboarding?role=${requestedRole}`
      : "/onboarding";
    redirect(`/signin?next=${encodeURIComponent(nextPath)}`);
  }

  if (activeSession.account.isAdmin) {
    redirect("/admin/queue");
  }

  const onboardingState = await getOnboardingState(
    activeSession.account.id,
    requestedRole,
  );

  return (
    <OnboardingWizard
      key={onboardingState.role}
      initialState={onboardingState}
    />
  );
}
