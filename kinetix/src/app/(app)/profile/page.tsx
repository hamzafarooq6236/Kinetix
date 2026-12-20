import type { Metadata } from "next";
import { changeEmail, requestIdentity, saveClient, saveFreelancer } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { Area, Check, Choice, Columns, Field, PageHead, Panel, Row, Stack, Status, Tag } from "@/components/kit";
import { when } from "@/lib/format";
import { requireMember } from "@/lib/session";
import type { CurrentAccount } from "@/server/account-service";
import { db } from "@/server/infra/db";
import { CATEGORIES } from "@/server/rules/scoping";

export const metadata: Metadata = { title: "Profile and roles" };
const ZONES: [string, string][] = [["Asia/Karachi", "Asia/Karachi (PKT)"], ["UTC", "UTC"], ["Europe/London", "Europe/London"], ["America/New_York", "America/New York"], ["Asia/Dubai", "Asia/Dubai"]];

const Activation = ({ at }: { at?: Date | null }) => <Tag tone={at ? "ok" : "warn"}>{at ? "Active" : "Not active"}</Tag>;
const Basics = ({ a, prefix }: { a: CurrentAccount; prefix: string }) => (
  <>
    <Field id={`${prefix}-name`} label="Display name" name="displayName" defaultValue={a.displayName} maxLength={80} required />
    <Choice id={`${prefix}-zone`} label="Timezone" name="timezone" defaultValue={a.timezone} options={ZONES} required />
  </>
);

function ClientPanel({ a }: { a: CurrentAccount }) {
  const c = a.clientProfile;
  return (
    <Panel title="Client profile" aside={<Activation at={c?.activatedAt} />}>
      <ActionForm action={saveClient} submit={c?.activatedAt ? "Save Client profile" : "Activate Client role"}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Basics a={a} prefix="client" />
          <Choice label="Classification" name="classification" defaultValue={c?.classification} options={["Individual", "Organization"]} required />
          <Field label="Organization name" name="organizationName" defaultValue={c?.organizationName ?? ""} maxLength={120} />
        </div>
      </ActionForm>
    </Panel>
  );
}

function FreelancerPanel({ a }: { a: CurrentAccount }) {
  const f = a.freelancerProfile;
  return (
    <Panel title="Freelancer profile" aside={<Activation at={f?.activatedAt} />}>
      <ActionForm action={saveFreelancer} submit={f?.activatedAt ? "Save Freelancer profile" : "Activate Freelancer role"}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Basics a={a} prefix="freelancer" />
          <Field label="Headline" name="headline" defaultValue={f?.headline} maxLength={120} required wide />
          <Area label="Description" name="description" defaultValue={f?.description} maxLength={2000} required />
          <Field label="Skills" name="skills" defaultValue={f?.skills.join(", ")} hint="Separate skills with commas." required wide />
          <fieldset className="sm:col-span-2">
            <legend className="text-sm font-semibold">Work categories</legend>
            <div className="grid sm:grid-cols-2">{CATEGORIES.map((c) => <Check key={c} name="categories" value={c} defaultChecked={f?.categories.includes(c)}>{c}</Check>)}</div>
          </fieldset>
          <Choice label="Availability" name="availability" defaultValue={f?.availability} options={["Available", "Limited", "Unavailable"]} required />
          <Field label="Minimum project budget (PKR)" name="minBudget" inputMode="decimal" defaultValue={f?.minBudget?.toString() ?? ""} hint="Leave empty for no minimum." />
          <Field label="Portfolio link" name="portfolioUrl" type="url" defaultValue={f?.portfolioUrl ?? ""} placeholder="https://" wide />
        </div>
      </ActionForm>
      <p className="mt-4 text-xs leading-relaxed text-muted-foreground">First activation adds 10 proposal credits. An approved identity adds 2 more, once.</p>
    </Panel>
  );
}

export default async function ProfilePage() {
  const a = await requireMember();
  const [request, logins] = await Promise.all([
    db.identityRequest.findFirst({ where: { accountId: a.id }, orderBy: { createdAt: "desc" } }),
    db.loginEvent.findMany({ where: { accountId: a.id }, orderBy: { at: "desc" }, take: 5 }),
  ]);
  const freelancerFirst = (a.activeRole ?? (a.freelancerProfile ? "Freelancer" : "Client")) === "Freelancer";
  return (
    <>
      <PageHead title="Your profile and roles" sub={`${a.email}. Both roles share one account, email and identity.`} />
      <Columns>
        <Stack>{freelancerFirst ? <><FreelancerPanel a={a} /><ClientPanel a={a} /></> : <><ClientPanel a={a} /><FreelancerPanel a={a} /></>}</Stack>
        <Stack>
          <Panel title="Mock identity" aside={a.identityStatus === "None" ? <Tag>Not requested</Tag> : <Status value={a.identityStatus} />}>
            {request && <Row label="Reference">{request.reference}</Row>}
            {request?.reason && <Row label="Review reason">{request.reason}</Row>}
            {(a.identityStatus === "None" || a.identityStatus === "Rejected") && (
              <ActionForm action={requestIdentity} submit="Request approval" className="grid gap-3">
                <Field label="Synthetic reference" name="reference" placeholder="MOCK-CLIENT-014" maxLength={45} required />
                <Check name="declared">This is a synthetic identity reference for the academic prototype.</Check>
              </ActionForm>
            )}
            <p className="mt-3 text-xs text-muted-foreground">Never enter a CNIC number or upload an identity document.</p>
          </Panel>
          <Panel title="Change email">
            <ActionForm action={changeEmail} submit="Send confirmation link" variant="outline">
              <Field label="New email address" name="newEmail" type="email" autoComplete="off" required />
              <Field label="Current password" name="currentPassword" type="password" autoComplete="current-password" required />
            </ActionForm>
          </Panel>
          <Panel title="Recent sign-ins">{logins.map((l) => <Row key={l.id} label={when(l.at, a.timezone)}>{l.success ? "Signed in" : "Failed"}</Row>)}</Panel>
        </Stack>
      </Columns>
    </>
  );
}
