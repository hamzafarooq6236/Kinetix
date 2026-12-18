import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHead } from "@/components/kit";
import { PassportView } from "@/components/passport-view";
import { requireMember } from "@/lib/session";
import { viewPassport } from "@/server/verification-service";

export const metadata: Metadata = { title: "Candidate Passport" };

export default async function CandidatePassport({ params }: { params: Promise<{ id: string }> }) {
  const a = await requireMember();
  const p = await viewPassport(a.id, (await params).id);
  if (!p) notFound();
  return (
    <>
      <PageHead title={`${p.displayName}: Reputation Passport`} sub="Approved summary. Contact details and raw evidence stay private." />
      <PassportView p={p} />
    </>
  );
}
