import type { Metadata } from "next";
import Link from "next/link";
import { submitEvidence } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { Empty, Field, PageHead, Panel, Status } from "@/components/kit";
import { PassportView } from "@/components/passport-view";
import { buttonVariants } from "@/components/ui/button";
import { requireMember } from "@/lib/session";
import { db } from "@/server/infra/db";
import { passport } from "@/server/verification-service";

export const metadata: Metadata = { title: "Reputation Passport" };

export default async function PassportPage() {
  const a = await requireMember();
  const head = <PageHead title="Your Reputation Passport" sub="What matched Clients can see, and the evidence behind it." />;
  if (!a.freelancerProfile?.activatedAt) return <>{head}<Panel title="Freelancer role"><Empty title="Activate your Freelancer role" action={<Link href="/profile" className={buttonVariants()}>Complete your profile</Link>}>Your Passport opens when the Freelancer profile is complete.</Empty></Panel></>;
  const [p, evidence] = await Promise.all([passport(a.id), db.competenceEvidence.findMany({ where: { accountId: a.id }, orderBy: { createdAt: "desc" } })]);
  return (
    <>
      {head}
      <PassportView p={p}>
        <Panel title="Submit competence evidence">
          <ActionForm action={submitEvidence} submit="Submit for administrator review" pending="Uploading...">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Credential title" name="title" maxLength={120} required />
              <Field label="Issuer" name="issuer" maxLength={120} required />
              <Field label="Issue date" name="issueDate" type="date" required />
              <Field label="Expiry date" name="expiryDate" type="date" />
              <Field label="Relevant skills" name="skills" hint="Separate skills with commas." required />
              <Field label="Credential reference" name="reference" maxLength={120} />
              <Field label="Issuer score" name="issuerScore" maxLength={60} hint="Only if the issuer states one." />
              <Field label="Evidence file" name="file" type="file" accept=".pdf,.png,.jpg,.jpeg" hint="PDF, PNG or JPEG, up to 10 MB. Only you and reviewers can open it." required />
            </div>
          </ActionForm>
        </Panel>
        {evidence.length > 0 && (
          <Panel title="Your evidence" flush>
            <ul className="divide-y">
              {evidence.map((e) => (
                <li key={e.id} className="flex flex-wrap items-center gap-3 px-5 py-4 text-sm">
                  <div className="min-w-0 flex-1">
                    <strong className="break-words">{e.title}</strong>
                    <p className="break-words text-muted-foreground">{e.issuer}{e.reason && `. Review: ${e.reason}`}</p>
                  </div>
                  <Status value={e.status} />
                  <a href={`/evidence/${e.id}`} aria-label={`Download ${e.title}`} className="flex min-h-11 items-center text-primary underline">Download</a>
                </li>
              ))}
            </ul>
          </Panel>
        )}
      </PassportView>
    </>
  );
}
