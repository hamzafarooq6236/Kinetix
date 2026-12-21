import { notFound, redirect } from "next/navigation";
import { TalentDossier } from "@/components/talent/talent-dossier";
import { getCurrentSession } from "@/server/auth-service";
import { MatchingServiceError, getTalentDossier } from "@/server/matching-service";

export const dynamic = "force-dynamic";

/** Talent Dossier: AG-02 ranking with R14 factor bars, CAP-03 rationale and Passport slide-over. */
export default async function ProjectTalentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const activeSession = await getCurrentSession();
  if (!activeSession) {
    redirect(`/signin?next=${encodeURIComponent(`/projects/${id}/talent`)}`);
  }
  if (activeSession.account.isAdmin) {
    redirect("/admin/queue");
  }

  let dossier;
  try {
    dossier = await getTalentDossier(activeSession.account.id, id);
  } catch (error) {
    if (error instanceof MatchingServiceError && error.code === "PROJECT_NOT_FOUND") notFound();
    throw error;
  }

  return <TalentDossier dossier={dossier} />;
}
