import type { Metadata } from "next";
import { PageHead } from "@/components/kit";
import { Onboarding } from "@/components/onboarding";
import { requireMember } from "@/lib/session";

export const metadata: Metadata = { title: "Set up your account" };

export default async function OnboardingPage() {
  const a = await requireMember();
  return <div className="mx-auto max-w-3xl"><PageHead title={`Welcome, ${a.displayName.split(" ")[0]}`} sub="Four quick questions. You can change every answer later." /><Onboarding start={a.activeRole === "Freelancer" ? "Freelancer" : "Client"} /></div>;
}
