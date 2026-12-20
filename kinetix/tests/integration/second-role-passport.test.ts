import { DeleteObjectCommand } from "@aws-sdk/client-s3";
import { NextRequest } from "next/server";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  GET as accountRoleGetRoute,
  POST as accountRolePostRoute,
} from "@/app/api/account/role/route";
import { GET as avatarStreamRoute } from "@/app/api/avatars/[accountId]/route";
import { GET as evidenceFileRoute } from "@/app/api/evidence/[id]/file/route";
import {
  GET as onboardingGetRoute,
  PATCH as onboardingPatchRoute,
  POST as onboardingPostRoute,
} from "@/app/api/onboarding/route";
import { GET as publicPassportGetRoute } from "@/app/api/passport/[id]/route";
import { config as proxyConfig, proxy } from "@/proxy";
import { createAdminAccount } from "@/server/admin-service";
import { AUDIT_ACTIONS } from "@/server/audit-service";
import { setBreachCheckDepsForTests } from "@/server/auth/breach-check";
import {
  confirmEmail,
  registerAccount,
  signInAccount,
} from "@/server/auth-service";
import { uploadAvatar } from "@/server/avatar-service";
import { getCreditBalance } from "@/server/credit-service";
import { db, disconnectDb } from "@/server/infra/db";
import {
  createMemoryEmailTransport,
  setEmailTransportForTests,
} from "@/server/infra/email/transport";
import { getEnv } from "@/server/infra/env";
import { getS3Client } from "@/server/infra/storage";
import {
  OnboardingServiceError,
  completeOnboardingRole,
  getOnboardingState,
  saveOnboardingDraft,
} from "@/server/onboarding-service";
import {
  PassportServiceError,
  getAccountRoleState,
  getOwnerPassportOverview,
  getPublicPassport,
  switchActiveRole,
} from "@/server/passport-service";
import {
  decideCompetenceEvidence,
  decideIdentityRequest,
  submitIdentityRequest,
  uploadCompetenceEvidence,
} from "@/server/verification-service";
import { resetTestDatabase } from "../helpers/integration";

const VALID_PNG_BYTES = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

const VALID_PDF_BYTES = Buffer.from(
  "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n",
  "utf8",
);

function extractTokenFromEmail(text: string, html: string): string {
  const pattern = /\/verify-email\?token=([A-Za-z0-9_-]+)/;
  const match = text.match(pattern) ?? html.match(pattern);
  if (!match?.[1]) {
    throw new Error("Expected confirmation link with token in email body");
  }
  return decodeURIComponent(match[1]);
}

function cookieHeaderValue(setCookies: readonly string[]): string {
  return setCookies
    .map((entry) => entry.split(";")[0]?.trim())
    .filter((pair): pair is string => Boolean(pair))
    .join("; ");
}

describe("second-role activation, active-only role switching & public Reputation Passport (Ticket #9)", () => {
  const emailCapture = createMemoryEmailTransport();
  const uploadedS3Objects: Array<{ bucket: string; key: string }> = [];

  beforeEach(async () => {
    await resetTestDatabase();
    emailCapture.clear();
    uploadedS3Objects.length = 0;
    setEmailTransportForTests(emailCapture);
    setBreachCheckDepsForTests({
      fetchImpl: (async () => new Response("", { status: 200 })) as typeof fetch,
      onLog: () => {},
    });
  });

  afterEach(async () => {
    setEmailTransportForTests(null);
    setBreachCheckDepsForTests(null);

    if (uploadedS3Objects.length > 0) {
      const s3 = getS3Client();
      for (const obj of uploadedS3Objects) {
        await s3
          .send(new DeleteObjectCommand({ Bucket: obj.bucket, Key: obj.key }))
          .catch(() => {});
      }
      uploadedS3Objects.length = 0;
    }
  });

  afterAll(async () => {
    await disconnectDb();
  });

  it("lets an active Client initiate and activate Freelancer as a second role without disturbing activeRole until completion, grants +10/+2 idempotently once, audits ROLE_ACTIVATED, and enforces active-only switching", async () => {
    const admin = await createAdminAccount({
      email: "admin.secondrole@example.pk",
      password: "harbor lantern sovereign 9912",
      displayName: "Platform Admin",
    });

    const reg = await registerAccount({
      email: "nadia.dual@example.pk",
      password: "velvet compass cedar 4419",
      displayName: "Nadia Tariq",
      role: "Client",
    });
    const accountId = reg.account.id;
    await confirmEmail(
      extractTokenFromEmail(
        emailCapture.sent[0]!.text,
        emailCapture.sent[0]!.html,
      ),
    );

    // Activate initial Client role
    await completeOnboardingRole(accountId, "Client", {
      classification: "Organization",
      organizationName: "Lahore Civic Studio",
      contactName: "Nadia Tariq",
      contactPhone: "+92-300-1112233",
      onboardingStep: 4,
    });

    const signIn = await signInAccount(
      {
        email: "nadia.dual@example.pk",
        password: "velvet compass cedar 4419",
      },
      new Headers(),
    );
    const cookie = cookieHeaderValue(signIn.setCookies);

    // Before second role starts: only Client is Active; switching to Freelancer is blocked
    const roleStateBeforeRes = await accountRoleGetRoute(
      new Request("http://localhost:3000/api/account/role", {
        headers: { cookie },
      }),
    );
    expect(roleStateBeforeRes.status).toBe(200);
    const roleStateBefore = await roleStateBeforeRes.json();
    expect(roleStateBefore.activeRole).toBe("Client");
    expect(roleStateBefore.activeRoles).toEqual(["Client"]);
    expect(roleStateBefore.inactiveSecondRole).toBe("Freelancer");

    const switchBlockedMissingRes = await accountRolePostRoute(
      new Request("http://localhost:3000/api/account/role", {
        method: "POST",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({ role: "Freelancer" }),
      }),
    );
    expect(switchBlockedMissingRes.status).toBe(400);
    expect((await switchBlockedMissingRes.json()).error.code).toBe(
      "ROLE_NOT_ACTIVE",
    );

    // Approve Nadia's synthetic identity BEFORE Freelancer activation to test +10 + +2 together
    const idReq = await submitIdentityRequest(accountId, {
      reference: "MOCK-NADIA-DUAL-01",
      syntheticDeclared: true,
    });
    const idDecision = await decideIdentityRequest({
      adminId: admin.account.id,
      requestId: idReq.id,
      decision: "Approved",
      reason: "Verified synthetic identity for dual-role participant.",
    });
    // Still Client-only so no verified Freelancer bonus granted yet
    expect(idDecision.bonusCreditsGranted).toBe(0);
    expect(await getCreditBalance(accountId)).toBe(0);

    // Initiate second-role Freelancer onboarding via GET /api/onboarding?role=Freelancer
    // Must lazily create Incomplete FreelancerProfile WITHOUT changing Account.activeRole
    const initRes = await onboardingGetRoute(
      new Request("http://localhost:3000/api/onboarding?role=Freelancer", {
        headers: { cookie },
      }),
    );
    expect(initRes.status).toBe(200);
    const initPayload = await initRes.json();
    expect(initPayload.role).toBe("Freelancer");
    expect(initPayload.profileStatus).toBe("Incomplete");
    expect(initPayload.account.activeRole).toBe("Client");
    expect(initPayload.freelancerProfile?.status).toBe("Incomplete");

    // Save partial Freelancer draft -> activeRole STILL Client, Freelancer STILL Incomplete
    const draftRes = await onboardingPatchRoute(
      new Request("http://localhost:3000/api/onboarding", {
        method: "PATCH",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({
          role: "Freelancer",
          stepData: {
            headline: "Principal Distributed Systems & FinTech Engineer",
            description:
              "Architecting high-reliability payment rails, Postgres schemas, and audited APIs for regional teams.",
            onboardingStep: 2,
          },
        }),
      }),
    );
    expect(draftRes.status).toBe(200);
    const draftPayload = await draftRes.json();
    expect(draftPayload.account.activeRole).toBe("Client");
    expect(draftPayload.profileStatus).toBe("Incomplete");

    // Switching to Incomplete Freelancer is STILL refused with 400 ROLE_NOT_ACTIVE
    await expect(switchActiveRole(accountId, "Freelancer")).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof PassportServiceError &&
        err.code === "ROLE_NOT_ACTIVE" &&
        err.status === 400,
    );

    // Public Passport is NOT visible yet while Freelancer is Incomplete
    expect(await getPublicPassport(accountId)).toBeNull();
    const unpubPassportRes = await publicPassportGetRoute(
      new Request(`http://localhost:3000/api/passport/${accountId}`),
      { params: Promise.resolve({ id: accountId }) },
    );
    expect(unpubPassportRes.status).toBe(404);

    // Complete Freelancer second role -> flips to Active, switches activeRole to Freelancer,
    // grants +10 activation + +2 verified bonus = 12 credits, and audits ROLE_ACTIVATED
    const activateRes = await onboardingPostRoute(
      new Request("http://localhost:3000/api/onboarding", {
        method: "POST",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({
          role: "Freelancer",
          finalData: {
            skills: ["TypeScript", "PostgreSQL", "Payment Gateways"],
            categories: ["FinTech & Payments", "Web & Full-Stack"],
            minBudget: 300000,
            availability: "Available",
            portfolioUrl: "https://nadia-systems.example.pk",
            onboardingStep: 4,
          },
        }),
      }),
    );
    expect(activateRes.status).toBe(200);
    const activatePayload = await activateRes.json();
    expect(activatePayload.activated).toBe(true);
    expect(activatePayload.alreadyActive).toBe(false);
    expect(activatePayload.role).toBe("Freelancer");
    expect(activatePayload.profileStatus).toBe("Active");
    expect(activatePayload.creditsGranted).toBe(12);
    expect(activatePayload.creditBalance).toBe(12);

    // Re-running completeOnboardingRole stays strictly idempotent (0 new credits, balance stays 12)
    const rerun = await completeOnboardingRole(accountId, "Freelancer");
    expect(rerun.alreadyActive).toBe(true);
    expect(rerun.creditsGranted).toBe(0);
    expect(rerun.creditBalance).toBe(12);

    // Account.activeRole switched to Freelancer
    const accountAfter = await db.account.findUniqueOrThrow({
      where: { id: accountId },
      select: { activeRole: true },
    });
    expect(accountAfter.activeRole).toBe("Freelancer");

    // ROLE_ACTIVATED audit events recorded for both Client and Freelancer activations
    const roleAuditEvents = await db.auditEvent.findMany({
      where: {
        actorId: accountId,
        action: AUDIT_ACTIONS.ROLE_ACTIVATED,
      },
      orderBy: { at: "asc" },
    });
    expect(roleAuditEvents.length).toBe(2);
    expect(roleAuditEvents[1]?.targetType).toBe("FreelancerProfile");

    // Both roles are now Active -> switching via POST /api/account/role succeeds both ways
    const roleStateBoth = await getAccountRoleState(accountId);
    expect(roleStateBoth.activeRoles).toEqual(["Client", "Freelancer"]);
    expect(roleStateBoth.inactiveSecondRole).toBeNull();
    expect(roleStateBoth.activeRole).toBe("Freelancer");

    const switchToClientRes = await accountRolePostRoute(
      new Request("http://localhost:3000/api/account/role", {
        method: "POST",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({ role: "Client" }),
      }),
    );
    expect(switchToClientRes.status).toBe(200);
    expect((await switchToClientRes.json()).activeRole).toBe("Client");

    const switchBackRes = await accountRolePostRoute(
      new Request("http://localhost:3000/api/account/role", {
        method: "POST",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({ role: "Freelancer" }),
      }),
    );
    expect(switchBackRes.status).toBe(200);
    expect((await switchBackRes.json()).activeRole).toBe("Freelancer");
  });

  it("lets an active Freelancer activate Client as a second role and switch cleanly between both active roles", async () => {
    const reg = await registerAccount({
      email: "saad.fl2client@example.pk",
      password: "amber orchard glacier 3309",
      displayName: "Saad Qureshi",
      role: "Freelancer",
    });
    const accountId = reg.account.id;
    await confirmEmail(
      extractTokenFromEmail(
        emailCapture.sent[0]!.text,
        emailCapture.sent[0]!.html,
      ),
    );

    const flAct = await completeOnboardingRole(accountId, "Freelancer", {
      headline: "Senior Mobile & Offline POS Developer",
      description:
        "Shipping offline-capable Flutter and Kotlin point-of-sale applications with automated test harnesses.",
      skills: ["Flutter", "Kotlin"],
      categories: ["Mobile Apps"],
      minBudget: 200000,
      availability: "Available",
    });
    expect(flAct.creditsGranted).toBe(10);

    // Switching to missing Client role is rejected
    await expect(switchActiveRole(accountId, "Client")).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof PassportServiceError && err.code === "ROLE_NOT_ACTIVE",
    );

    // Initiate Client onboarding lazily without disturbing activeRole = Freelancer
    const clientInit = await getOnboardingState(accountId, "Client");
    expect(clientInit.role).toBe("Client");
    expect(clientInit.profileStatus).toBe("Incomplete");
    expect(clientInit.account.activeRole).toBe("Freelancer");

    // Save draft -> still Freelancer active
    await saveOnboardingDraft(accountId, "Client", {
      classification: "Individual",
      contactName: "Saad Qureshi",
      onboardingStep: 3,
    });
    const duringDraft = await db.account.findUniqueOrThrow({
      where: { id: accountId },
      select: { activeRole: true },
    });
    expect(duringDraft.activeRole).toBe("Freelancer");

    // Activate Client -> activeRole switches to Client, credits stay 10, ROLE_ACTIVATED logged
    const clientAct = await completeOnboardingRole(accountId, "Client");
    expect(clientAct.activated).toBe(true);
    expect(clientAct.profileStatus).toBe("Active");
    expect(clientAct.creditsGranted).toBe(0);
    expect(clientAct.creditBalance).toBe(10);

    const afterClient = await db.account.findUniqueOrThrow({
      where: { id: accountId },
      select: { activeRole: true },
    });
    expect(afterClient.activeRole).toBe("Client");

    // Switch back to Freelancer
    const switched = await switchActiveRole(accountId, "Freelancer");
    expect(switched.activeRole).toBe("Freelancer");
    expect(switched.activeRoles).toEqual(["Client", "Freelancer"]);
  });

  it("strictly blocks Admin accounts (403 ADMIN_NOT_ALLOWED) from onboarding, activating, or switching marketplace roles and never exposes Admin passports", async () => {
    const admin = await createAdminAccount({
      email: "admin.isolated@example.pk",
      password: "granite beacon citadel 8821",
      displayName: "Governance Admin",
    });

    await expect(
      getOnboardingState(admin.account.id, "Client"),
    ).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof OnboardingServiceError &&
        err.code === "ADMIN_NOT_ALLOWED" &&
        err.status === 403,
    );

    await expect(
      saveOnboardingDraft(admin.account.id, "Freelancer", {
        headline: "Should Never Save",
      }),
    ).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof OnboardingServiceError &&
        err.code === "ADMIN_NOT_ALLOWED" &&
        err.status === 403,
    );

    await expect(
      completeOnboardingRole(admin.account.id, "Client", {
        classification: "Individual",
        contactName: "Admin",
      }),
    ).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof OnboardingServiceError &&
        err.code === "ADMIN_NOT_ALLOWED" &&
        err.status === 403,
    );

    await expect(
      switchActiveRole(admin.account.id, "Client"),
    ).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof PassportServiceError &&
        err.code === "ADMIN_NOT_ALLOWED" &&
        err.status === 403,
    );

    const adminSignIn = await signInAccount(
      {
        email: "admin.isolated@example.pk",
        password: "granite beacon citadel 8821",
      },
      new Headers(),
    );
    const adminCookie = cookieHeaderValue(adminSignIn.setCookies);

    const postRoleRes = await accountRolePostRoute(
      new Request("http://localhost:3000/api/account/role", {
        method: "POST",
        headers: { cookie: adminCookie, "content-type": "application/json" },
        body: JSON.stringify({ role: "Freelancer" }),
      }),
    );
    expect(postRoleRes.status).toBe(403);
    expect((await postRoleRes.json()).error.code).toBe("ADMIN_NOT_ALLOWED");

    const getRoleRes = await accountRoleGetRoute(
      new Request("http://localhost:3000/api/account/role", {
        headers: { cookie: adminCookie },
      }),
    );
    expect(getRoleRes.status).toBe(200);
    const getRolePayload = await getRoleRes.json();
    expect(getRolePayload.isAdmin).toBe(true);
    expect(getRolePayload.activeRoles).toEqual([]);
    expect(getRolePayload.canStartSecondRole).toBe(false);

    expect(await getPublicPassport(admin.account.id)).toBeNull();
    const adminPassportRes = await publicPassportGetRoute(
      new Request(`http://localhost:3000/api/passport/${admin.account.id}`),
      { params: Promise.resolve({ id: admin.account.id }) },
    );
    expect(adminPassportRes.status).toBe(404);
  });

  it("serves sanitized public Passport and public Freelancer avatar WITHOUT authentication while hiding private/non-approved/expired fields and keeping private evidence locked", async () => {
    const admin = await createAdminAccount({
      email: "admin.passport@example.pk",
      password: "quartz horizon willow 6604",
      displayName: "Passport Reviewer",
    });

    const fl = await registerAccount({
      email: "zainab.secret.email@example.pk",
      password: "saffron meadow river 2026",
      displayName: "Zainab Malik",
      role: "Freelancer",
    });
    const flId = fl.account.id;
    await confirmEmail(
      extractTokenFromEmail(
        emailCapture.sent[0]!.text,
        emailCapture.sent[0]!.html,
      ),
    );

    // Also add a Client profile with a private phone number to prove it is never leaked on Passport
    await completeOnboardingRole(flId, "Client", {
      classification: "Individual",
      contactName: "Zainab Malik",
      contactPhone: "+92-333-9998877",
    });

    // Upload avatar and activate Freelancer role
    const avatarUpload = await uploadAvatar(flId, {
      buffer: VALID_PNG_BYTES,
      declaredMime: "image/png",
      fileName: "zainab.png",
    });
    uploadedS3Objects.push({
      bucket: getEnv().S3_BUCKET_AVATARS,
      key: avatarUpload.avatarStorageKey,
    });

    await completeOnboardingRole(flId, "Freelancer", {
      headline: "Cloud Security & Next.js Platform Architect",
      description:
        "Designing audited multi-tenant web applications, PostgreSQL indexing strategies, and S3 storage pipelines.",
      skills: ["TypeScript", "Next.js", "PostgreSQL", "Cybersecurity"],
      categories: ["Web & Full-Stack", "QA & Security"],
      minBudget: 280000,
      availability: "Limited",
      portfolioUrl: "https://zainab-malik.example.pk",
    });

    // Submit & approve synthetic identity (MOCK-ZAINAB-7741 must NEVER appear publicly)
    const idReq = await submitIdentityRequest(flId, {
      reference: "MOCK-ZAINAB-7741",
      syntheticDeclared: true,
    });
    await decideIdentityRequest({
      adminId: admin.account.id,
      requestId: idReq.id,
      decision: "Approved",
      reason: "Internal admin identity note secret-reason-id",
    });

    const evidenceBucket = getEnv().S3_BUCKET_EVIDENCE;
    const uploadAndTrack = async (input: {
      title: string;
      issuer: string;
      skills: string[];
      issueDate: string;
      expiryDate?: string | null;
      reference?: string;
    }) => {
      const ev = await uploadCompetenceEvidence(flId, {
        ...input,
        buffer: VALID_PDF_BYTES,
        fileName: `${input.title.toLowerCase().replace(/\s+/g, "-")}.pdf`,
        declaredMime: "application/pdf",
      });
      const row = await db.competenceEvidence.findUniqueOrThrow({
        where: { id: ev.id },
        select: { storageKey: true },
      });
      uploadedS3Objects.push({ bucket: evidenceBucket, key: row.storageKey });
      return { ev, storageKey: row.storageKey };
    };

    // 1. Approved & unexpired (future expiry)
    const c1 = await uploadAndTrack({
      title: "AWS Solutions Architect",
      issuer: "Amazon Web Services",
      skills: ["AWS", "Cloud Security"],
      issueDate: "2025-05-10",
      expiryDate: "2029-05-10",
      reference: "PRIV-REF-AWS-1",
    });
    await decideCompetenceEvidence({
      adminId: admin.account.id,
      evidenceId: c1.ev.id,
      decision: "Approved",
      reason: "Verified official AWS transcript secret-reason-c1",
    });

    // 2. Approved & no expiry
    const c2 = await uploadAndTrack({
      title: "PostgreSQL Database Engineer",
      issuer: "EDB Academy",
      skills: ["PostgreSQL"],
      issueDate: "2024-09-01",
      expiryDate: null,
    });
    await decideCompetenceEvidence({
      adminId: admin.account.id,
      evidenceId: c2.ev.id,
      decision: "Approved",
      reason: "Verified EDB credential secret-reason-c2",
    });

    // 3. Approved duplicate title+issuer (must NOT add extra competency points)
    const c3Dup = await uploadAndTrack({
      title: "  aws solutions architect ",
      issuer: "amazon web services",
      skills: ["AWS"],
      issueDate: "2025-05-10",
      expiryDate: "2029-05-10",
    });
    await decideCompetenceEvidence({
      adminId: admin.account.id,
      evidenceId: c3Dup.ev.id,
      decision: "Approved",
      reason: "Duplicate upload approved secret-reason-c3",
    });

    // 4. Approved but EXPIRED (expiryDate in past -> must be excluded from public Passport & score!)
    const c4Expired = await uploadAndTrack({
      title: "Legacy Expired Cert Title",
      issuer: "Old Vendor",
      skills: ["Legacy"],
      issueDate: "2020-01-01",
      expiryDate: "2022-01-01",
    });
    await decideCompetenceEvidence({
      adminId: admin.account.id,
      evidenceId: c4Expired.ev.id,
      decision: "Approved",
      reason: "Approved historical cert secret-reason-c4",
    });

    // 5. Pending (must be excluded)
    const c5Pending = await uploadAndTrack({
      title: "Unreviewed Pending Credential",
      issuer: "Pending Institute",
      skills: ["PendingSkill"],
      issueDate: "2026-01-15",
    });

    // 6. Rejected (must be excluded)
    const c6Rejected = await uploadAndTrack({
      title: "Rejected Blurry Scan Cert",
      issuer: "Rejected Org",
      skills: ["RejectedSkill"],
      issueDate: "2026-01-15",
    });
    await decideCompetenceEvidence({
      adminId: admin.account.id,
      evidenceId: c6Rejected.ev.id,
      decision: "Rejected",
      reason: "Unreadable document secret-reason-c6",
    });

    // 7. Approved then Revoked (must be excluded)
    const c7Revoked = await uploadAndTrack({
      title: "Revoked Misrepresented Cert",
      issuer: "Revoked Org",
      skills: ["RevokedSkill"],
      issueDate: "2026-01-15",
    });
    await decideCompetenceEvidence({
      adminId: admin.account.id,
      evidenceId: c7Revoked.ev.id,
      decision: "Approved",
      reason: "Initially approved",
    });
    await decideCompetenceEvidence({
      adminId: admin.account.id,
      evidenceId: c7Revoked.ev.id,
      decision: "Revoked",
      reason: "Issuer invalidated credential secret-reason-c7",
    });

    // Request GET /api/passport/[id] WITHOUT any authentication headers!
    const passportRes = await publicPassportGetRoute(
      new Request(`http://localhost:3000/api/passport/${flId}`),
      { params: Promise.resolve({ id: flId }) },
    );
    expect(passportRes.status).toBe(200);
    expect(passportRes.headers.get("cache-control")).toBe("no-store");

    const rawJson = await passportRes.text();
    const dto = JSON.parse(rawJson);

    // Sanitized public fields
    expect(dto.accountId).toBe(flId);
    expect(dto.displayName).toBe("Zainab Malik");
    expect(dto.avatarUrl).toBe(`/api/avatars/${flId}`);
    expect(dto.identityVerified).toBe(true);
    expect(dto.headline).toBe("Cloud Security & Next.js Platform Architect");
    expect(dto.skills).toEqual([
      "TypeScript",
      "Next.js",
      "PostgreSQL",
      "Cybersecurity",
    ]);
    expect(dto.categories).toEqual(["Web & Full-Stack", "QA & Security"]);
    expect(dto.availability).toBe("Limited");
    expect(dto.portfolioUrl).toBe("https://zainab-malik.example.pk/");

    // Competency math: 2 distinct approved unexpired certs = 10 pts, 0 projects -> Badge Tier MUST stay None!
    expect(dto.completedProjects).toBe(0);
    expect(dto.projectPoints).toBe(0);
    expect(dto.certificatePoints).toBe(10);
    expect(dto.competencyPoints).toBe(10);
    expect(dto.badgeTier).toBe("None");
    expect(dto.reputationScore).toBe(50);
    expect(dto.reputationIsDefault).toBe(true);

    // Approved unexpired certificates ONLY, with strictly allowed public keys
    const certTitles = dto.approvedCertificates.map(
      (c: { title: string }) => c.title,
    );
    expect(certTitles).toContain("AWS Solutions Architect");
    expect(certTitles).toContain("PostgreSQL Database Engineer");
    expect(certTitles).not.toContain("Legacy Expired Cert Title");
    expect(certTitles).not.toContain("Unreviewed Pending Credential");
    expect(certTitles).not.toContain("Rejected Blurry Scan Cert");
    expect(certTitles).not.toContain("Revoked Misrepresented Cert");

    for (const cert of dto.approvedCertificates) {
      expect(Object.keys(cert).sort()).toEqual([
        "expiryDate",
        "id",
        "issueDate",
        "issuer",
        "skills",
        "title",
      ]);
    }

    // Strict leakage checks against full serialized payload
    expect(rawJson).not.toContain("zainab.secret.email@example.pk");
    expect(rawJson).not.toContain("+92-333-9998877");
    expect(rawJson).not.toContain("MOCK-ZAINAB-7741");
    expect(rawJson).not.toContain("PRIV-REF-AWS-1");
    expect(rawJson).not.toContain(c1.storageKey);
    expect(rawJson).not.toContain(avatarUpload.avatarStorageKey);
    expect(rawJson).not.toContain("/api/evidence/");
    expect(rawJson).not.toContain("secret-reason-");
    expect(rawJson).not.toContain("Legacy Expired Cert Title");
    expect(rawJson).not.toContain(c5Pending.ev.title);
    expect(rawJson).not.toContain(c6Rejected.ev.title);
    expect(rawJson).not.toContain(c7Revoked.ev.title);

    // Owner overview reflects owner-only counts cleanly
    const ownerOverview = await getOwnerPassportOverview(flId);
    expect(ownerOverview.publicPassport?.accountId).toBe(flId);
    expect(ownerOverview.evidenceCounts.pending).toBe(1);
    expect(ownerOverview.evidenceCounts.rejected).toBe(1);
    expect(ownerOverview.evidenceCounts.revoked).toBe(1);
    expect(ownerOverview.evidenceCounts.expired).toBe(1);

    // Unauthenticated viewer CAN render the Active Freelancer's avatar on the public Passport
    const publicAvatarRes = await avatarStreamRoute(
      new Request(`http://localhost:3000/api/avatars/${flId}`),
      { params: Promise.resolve({ accountId: flId }) },
    );
    expect(publicAvatarRes.status).toBe(200);
    expect(publicAvatarRes.headers.get("content-type")).toBe("image/png");
    expect(publicAvatarRes.headers.get("x-content-type-options")).toBe(
      "nosniff",
    );
    const avatarBytes = Buffer.from(await publicAvatarRes.arrayBuffer());
    expect(avatarBytes.equals(VALID_PNG_BYTES)).toBe(true);

    // Private evidence download STILL strictly rejects unauthenticated callers (401)
    const unauthEvidenceRes = await evidenceFileRoute(
      new Request(`http://localhost:3000/api/evidence/${c1.ev.id}/file`),
      { params: Promise.resolve({ id: c1.ev.id }) },
    );
    expect(unauthEvidenceRes.status).toBe(401);

    // Active Client-only avatar is NOT publicly readable without authentication
    const clientOnly = await registerAccount({
      email: "client.private.avatar@example.pk",
      password: "copper lantern meadow 5511",
      displayName: "Private Client",
      role: "Client",
    });
    await completeOnboardingRole(clientOnly.account.id, "Client", {
      classification: "Individual",
      contactName: "Private Client",
    });
    const clientAvatar = await uploadAvatar(clientOnly.account.id, {
      buffer: VALID_PNG_BYTES,
      declaredMime: "image/png",
      fileName: "client.png",
    });
    uploadedS3Objects.push({
      bucket: getEnv().S3_BUCKET_AVATARS,
      key: clientAvatar.avatarStorageKey,
    });

    const unauthClientAvatarRes = await avatarStreamRoute(
      new Request(`http://localhost:3000/api/avatars/${clientOnly.account.id}`),
      { params: Promise.resolve({ accountId: clientOnly.account.id }) },
    );
    expect(unauthClientAvatarRes.status).toBe(401);

    // Suspending the Freelancer immediately hides BOTH their public Passport (404) AND unauthenticated avatar (401)
    await db.account.update({
      where: { id: flId },
      data: { status: "Suspended" },
    });

    const suspendedPassportRes = await publicPassportGetRoute(
      new Request(`http://localhost:3000/api/passport/${flId}`),
      { params: Promise.resolve({ id: flId }) },
    );
    expect(suspendedPassportRes.status).toBe(404);

    const suspendedAvatarRes = await avatarStreamRoute(
      new Request(`http://localhost:3000/api/avatars/${flId}`),
      { params: Promise.resolve({ accountId: flId }) },
    );
    expect(suspendedAvatarRes.status).toBe(401);

    // Unknown passport returns 404
    const unknownRes = await publicPassportGetRoute(
      new Request("http://localhost:3000/api/passport/nonexistent-id-999"),
      { params: Promise.resolve({ id: "nonexistent-id-999" }) },
    );
    expect(unknownRes.status).toBe(404);

    // Proxy protects /passport (exact) while leaving /passport/[id] strictly out of matcher
    expect(proxyConfig.matcher).toContain("/passport");
    expect(proxyConfig.matcher).not.toContain("/passport/:path*");
    const unauthOwnerPassport = proxy(
      new NextRequest("http://localhost:3000/passport"),
    );
    expect(unauthOwnerPassport.status).toBe(307);
    expect(unauthOwnerPassport.headers.get("location")).toBe(
      "http://localhost:3000/signin?next=%2Fpassport",
    );
  });
});
