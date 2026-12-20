import {
  DeleteObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import { Queue, Worker } from "bullmq";
import { NextRequest } from "next/server";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { GET as adminQueueGetRoute } from "@/app/api/admin/queue/route";
import { POST as adminEvidenceDecideRoute } from "@/app/api/admin/queue/evidence/[id]/route";
import { POST as adminIdentityDecideRoute } from "@/app/api/admin/queue/identity/[id]/route";
import { GET as evidenceFileRoute } from "@/app/api/evidence/[id]/file/route";
import {
  GET as notificationsGetRoute,
  PATCH as notificationsPatchRoute,
} from "@/app/api/notifications/route";
import {
  GET as evidenceGetRoute,
  POST as evidencePostRoute,
} from "@/app/api/verification/evidence/route";
import {
  GET as identityGetRoute,
  POST as identityPostRoute,
} from "@/app/api/verification/identity/route";
import { proxy } from "@/proxy";
import { createAdminAccount } from "@/server/admin-service";
import { AUDIT_ACTIONS } from "@/server/audit-service";
import { setBreachCheckDepsForTests } from "@/server/auth/breach-check";
import { registerAccount, signInAccount } from "@/server/auth-service";
import { getCreditBalance } from "@/server/credit-service";
import { db, disconnectDb } from "@/server/infra/db";
import {
  createMemoryEmailTransport,
  setEmailTransportForTests,
} from "@/server/infra/email/transport";
import { getEnv } from "@/server/infra/env";
import {
  closeQueueConnection,
  createWorkerConnection,
  getQueueConnection,
} from "@/server/infra/redis";
import { ensureBuckets, getS3Client } from "@/server/infra/storage";
import { completeOnboardingRole } from "@/server/onboarding-service";
import { EVIDENCE_MAX_BYTES } from "@/server/rules/verification";
import {
  decideCompetenceEvidence,
  decideIdentityRequest,
  listOwnerVerificationState,
  submitIdentityRequest,
  uploadCompetenceEvidence,
} from "@/server/verification-service";
import {
  HOUSEKEEPING_SCHEDULERS,
  MAINTENANCE_QUEUE_NAME,
  processHousekeepingJob,
  registerHousekeepingSchedulers,
  runCredentialExpirySweep,
  runTempUploadCleanup,
} from "@/worker/housekeeping";
import {
  cleanupTestRedisPrefix,
  getTestRedisPrefix,
  resetTestDatabase,
} from "../helpers/integration";

// Real minimal PDF bytes recognized by file-type@22.4.0 (%PDF-1.7 magic header)
const VALID_PDF_BYTES = Buffer.from(
  "%PDF-1.7\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [] /Count 0 >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n",
  "utf8",
);

// Real 1x1 PNG bytes recognized by file-type@22.4.0
const VALID_PNG_BYTES = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

function cookieHeaderValue(setCookies: readonly string[]): string {
  return setCookies
    .map((entry) => entry.split(";")[0]?.trim())
    .filter((pair): pair is string => Boolean(pair))
    .join("; ");
}

function buildFreelancerFinalData() {
  return {
    headline: "Senior Full-Stack Next.js & PostgreSQL Engineer",
    description:
      "I architect resilient TypeScript systems with strict validation, automated testing, and measurable milestone delivery.",
    skills: ["TypeScript", "Next.js", "PostgreSQL"],
    categories: ["Web & Full-Stack"],
    minBudget: 150000,
    availability: "Available" as const,
  };
}

describe("mock identity, competence evidence, admin queue & housekeeping (Ticket #8)", () => {
  const emailCapture = createMemoryEmailTransport();
  const uploadedEvidenceKeys: string[] = [];

  beforeEach(async () => {
    await resetTestDatabase();
    emailCapture.clear();
    uploadedEvidenceKeys.length = 0;
    setEmailTransportForTests(emailCapture);
    setBreachCheckDepsForTests({
      fetchImpl: (async () => new Response("", { status: 200 })) as typeof fetch,
      onLog: () => {},
    });
  });

  afterEach(async () => {
    setEmailTransportForTests(null);
    setBreachCheckDepsForTests(null);

    if (uploadedEvidenceKeys.length > 0) {
      const s3 = getS3Client();
      const bucket = getEnv().S3_BUCKET_EVIDENCE;
      for (const key of uploadedEvidenceKeys) {
        await s3
          .send(new DeleteObjectCommand({ Bucket: bucket, Key: key }))
          .catch(() => {});
      }
      uploadedEvidenceKeys.length = 0;
    }
  });

  afterAll(async () => {
    await closeQueueConnection();
    await disconnectDb();
  });

  it("enforces proxy protection on /verification and handles MOCK-* identity submission, validation, duplicate blocking, and Admin rejection + resubmission", async () => {
    // Proxy blocks unauthenticated access to /verification
    const unauthReq = new NextRequest("http://localhost:3000/verification");
    const proxyRes = proxy(unauthReq);
    expect(proxyRes.status).toBe(307);
    expect(proxyRes.headers.get("location")).toBe(
      "http://localhost:3000/signin?next=%2Fverification",
    );

    const password = "cedar lantern harbor 2026";
    const client = await registerAccount({
      email: "hira.client@example.pk",
      password,
      displayName: "Hira Saeed",
      role: "Client",
    });
    const clientSignIn = await signInAccount(
      {
        email: client.account.email,
        password,
      },
      new Headers(),
    );
    const clientCookie = cookieHeaderValue(clientSignIn.setCookies);

    const adminPassword = "ivory compass granite 9041";
    const admin = await createAdminAccount({
      email: "reviewer.admin@kinetix.pk",
      password: adminPassword,
      displayName: "Ayesha Admin",
    });
    const adminSignIn = await signInAccount(
      {
        email: admin.account.email,
        password: adminPassword,
      },
      new Headers(),
    );
    const adminCookie = cookieHeaderValue(adminSignIn.setCookies);

    // Rejects invalid format & missing synthetic declaration
    const badRefRes = await identityPostRoute(
      new Request("http://localhost:3000/api/verification/identity", {
        method: "POST",
        headers: {
          cookie: clientCookie,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          reference: "CNIC-42101-1234567-1",
          syntheticDeclared: true,
        }),
      }),
    );
    expect(badRefRes.status).toBe(400);
    expect((await badRefRes.json()).error.code).toBe(
      "INVALID_IDENTITY_REFERENCE",
    );

    const noDeclRes = await identityPostRoute(
      new Request("http://localhost:3000/api/verification/identity", {
        method: "POST",
        headers: {
          cookie: clientCookie,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          reference: "MOCK-HIRA-001",
          syntheticDeclared: false,
        }),
      }),
    );
    expect(noDeclRes.status).toBe(400);
    expect((await noDeclRes.json()).error.code).toBe(
      "SYNTHETIC_DECLARATION_REQUIRED",
    );

    // Rejects Admin submitting participant identity
    const adminSubmitRes = await identityPostRoute(
      new Request("http://localhost:3000/api/verification/identity", {
        method: "POST",
        headers: {
          cookie: adminCookie,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          reference: "MOCK-ADMIN-001",
          syntheticDeclared: true,
        }),
      }),
    );
    expect(adminSubmitRes.status).toBe(403);
    expect((await adminSubmitRes.json()).error.code).toBe("ADMIN_NOT_ALLOWED");

    // Valid submission creates Pending IdentityRequest, updates Account.identityStatus, records IDENTITY_SUBMITTED
    const okRes = await identityPostRoute(
      new Request("http://localhost:3000/api/verification/identity", {
        method: "POST",
        headers: {
          cookie: clientCookie,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          reference: "  mock-client-2026-01 ",
          syntheticDeclared: true,
        }),
      }),
    );
    expect(okRes.status).toBe(201);
    const createdBody = (await okRes.json()) as {
      request: { id: string; reference: string; status: string };
    };
    expect(createdBody.request.reference).toBe("MOCK-CLIENT-2026-01");
    expect(createdBody.request.status).toBe("Pending");

    const accountRow = await db.account.findUniqueOrThrow({
      where: { id: client.account.id },
    });
    expect(accountRow.identityStatus).toBe("Pending");

    const submitAudit = await db.auditEvent.findFirst({
      where: {
        action: AUDIT_ACTIONS.IDENTITY_SUBMITTED,
        targetId: createdBody.request.id,
      },
    });
    expect(submitAudit).not.toBeNull();
    expect(submitAudit?.actorId).toBe(client.account.id);

    // Duplicate Pending request blocked with 409
    const dupRes = await identityPostRoute(
      new Request("http://localhost:3000/api/verification/identity", {
        method: "POST",
        headers: {
          cookie: clientCookie,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          reference: "MOCK-CLIENT-2026-02",
          syntheticDeclared: true,
        }),
      }),
    );
    expect(dupRes.status).toBe(409);
    expect((await dupRes.json()).error.code).toBe("DUPLICATE_PENDING_IDENTITY");

    // Admin queue requires Admin session
    const nonAdminQueue = await adminQueueGetRoute(
      new Request("http://localhost:3000/api/admin/queue", {
        headers: { cookie: clientCookie },
      }),
    );
    expect(nonAdminQueue.status).toBe(403);

    const adminQueueRes = await adminQueueGetRoute(
      new Request("http://localhost:3000/api/admin/queue", {
        headers: { cookie: adminCookie },
      }),
    );
    expect(adminQueueRes.status).toBe(200);
    const queueData = (await adminQueueRes.json()) as {
      identityRequests: { id: string; reference: string }[];
      counts: { pendingIdentity: number; totalPending: number };
    };
    expect(queueData.counts.pendingIdentity).toBe(1);
    expect(queueData.identityRequests[0]?.id).toBe(createdBody.request.id);

    // Decision without valid reason rejected
    const noReasonRes = await adminIdentityDecideRoute(
      new Request(
        `http://localhost:3000/api/admin/queue/identity/${createdBody.request.id}`,
        {
          method: "POST",
          headers: {
            cookie: adminCookie,
            "content-type": "application/json",
          },
          body: JSON.stringify({ decision: "Rejected", reason: "no" }),
        },
      ),
      { params: Promise.resolve({ id: createdBody.request.id }) },
    );
    expect(noReasonRes.status).toBe(400);
    expect((await noReasonRes.json()).error.code).toBe(
      "INVALID_DECISION_REASON",
    );

    // Admin rejects with mandatory reason -> audit, notification, branded email
    emailCapture.clear();
    const rejectRes = await adminIdentityDecideRoute(
      new Request(
        `http://localhost:3000/api/admin/queue/identity/${createdBody.request.id}`,
        {
          method: "POST",
          headers: {
            cookie: adminCookie,
            "content-type": "application/json",
          },
          body: JSON.stringify({
            decision: "Rejected",
            reason: "Reference prefix does not match cohort naming policy.",
          }),
        },
      ),
      { params: Promise.resolve({ id: createdBody.request.id }) },
    );
    expect(rejectRes.status).toBe(200);
    const rejectBody = (await rejectRes.json()) as {
      accountIdentityStatus: string;
      auditEventId: string;
      notificationId: string;
    };
    expect(rejectBody.accountIdentityStatus).toBe("Rejected");

    const decisionAudit = await db.auditEvent.findUnique({
      where: { id: rejectBody.auditEventId },
    });
    expect(decisionAudit?.action).toBe(AUDIT_ACTIONS.IDENTITY_DECIDED);
    expect(decisionAudit?.reason).toBe(
      "Reference prefix does not match cohort naming policy.",
    );

    // Branded decision email captured
    expect(emailCapture.sent).toHaveLength(1);
    expect(emailCapture.sent[0]?.to).toBe(client.account.email);
    expect(emailCapture.sent[0]?.subject).toContain("Rejected");
    expect(emailCapture.sent[0]?.html).toContain(
      "Reference prefix does not match cohort naming policy.",
    );

    // Notification accessible via /api/notifications and markable as read
    const notifGet = await notificationsGetRoute(
      new Request("http://localhost:3000/api/notifications", {
        headers: { cookie: clientCookie },
      }),
    );
    expect(notifGet.status).toBe(200);
    const notifPayload = (await notifGet.json()) as {
      notifications: { id: string; readAt: string | null }[];
      unreadCount: number;
    };
    expect(notifPayload.unreadCount).toBe(1);
    expect(notifPayload.notifications[0]?.id).toBe(rejectBody.notificationId);

    const markReadRes = await notificationsPatchRoute(
      new Request("http://localhost:3000/api/notifications", {
        method: "PATCH",
        headers: {
          cookie: clientCookie,
          "content-type": "application/json",
        },
        body: JSON.stringify({ notificationId: rejectBody.notificationId }),
      }),
    );
    expect(markReadRes.status).toBe(200);
    const afterRead = (await (
      await notificationsGetRoute(
        new Request("http://localhost:3000/api/notifications", {
          headers: { cookie: clientCookie },
        }),
      )
    ).json()) as { unreadCount: number };
    expect(afterRead.unreadCount).toBe(0);

    // After rejection, applicant can resubmit a fresh MOCK-* reference
    const resubmitted = await submitIdentityRequest(client.account.id, {
      reference: "MOCK-CLIENT-2026-09",
      syntheticDeclared: true,
    });
    expect(resubmitted.status).toBe("Pending");
  });

  it("uploads magic-byte PDF/PNG evidence to SeaweedFS, rejects spoofed & >10MB files, enforces 403/audited EVIDENCE_VIEWED streaming, and supports approve/reject/revoke with mandatory reasons", async () => {
    const freelancerPassword = "amber forest summit 2026";
    const freelancer = await registerAccount({
      email: "sana.freelancer@example.pk",
      password: freelancerPassword,
      displayName: "Sana Tariq",
      role: "Freelancer",
    });
    const freelancerSignIn = await signInAccount(
      {
        email: freelancer.account.email,
        password: freelancerPassword,
      },
      new Headers(),
    );
    const freelancerCookie = cookieHeaderValue(freelancerSignIn.setCookies);

    const otherPassword = "silver river valley 2026";
    const otherUser = await registerAccount({
      email: "other.client@example.pk",
      password: otherPassword,
      displayName: "Usman Client",
      role: "Client",
    });
    const otherSignIn = await signInAccount(
      {
        email: otherUser.account.email,
        password: otherPassword,
      },
      new Headers(),
    );
    const otherCookie = cookieHeaderValue(otherSignIn.setCookies);

    const adminPassword = "obsidian harbor ridge 2026";
    const admin = await createAdminAccount({
      email: "queue.admin@kinetix.pk",
      password: adminPassword,
      displayName: "Tariq Admin",
    });
    const adminSignIn = await signInAccount(
      {
        email: admin.account.email,
        password: adminPassword,
      },
      new Headers(),
    );
    const adminCookie = cookieHeaderValue(adminSignIn.setCookies);

    // Client without FreelancerProfile cannot upload competence evidence
    const clientForm = new FormData();
    clientForm.append("title", "AWS Developer Associate");
    clientForm.append("issuer", "Amazon Web Services");
    clientForm.append("issueDate", "2025-08-14");
    clientForm.append(
      "file",
      new File([VALID_PDF_BYTES], "cert.pdf", { type: "application/pdf" }),
    );
    const clientUploadRes = await evidencePostRoute(
      new Request("http://localhost:3000/api/verification/evidence", {
        method: "POST",
        headers: { cookie: otherCookie },
        body: clientForm,
      }),
    );
    expect(clientUploadRes.status).toBe(403);
    expect((await clientUploadRes.json()).error.code).toBe(
      "FREELANCER_PROFILE_REQUIRED",
    );

    // Spoofed PDF (plain text / HTML bytes with .pdf name) rejected
    const spoofForm = new FormData();
    spoofForm.append("title", "Fake PDF Certificate");
    spoofForm.append("issuer", "Fake Issuer");
    spoofForm.append("issueDate", "2026-01-01");
    spoofForm.append(
      "file",
      new File(
        [Buffer.from("<script>alert(1)</script> not a real pdf", "utf8")],
        "fake.pdf",
        { type: "application/pdf" },
      ),
    );
    const spoofRes = await evidencePostRoute(
      new Request("http://localhost:3000/api/verification/evidence", {
        method: "POST",
        headers: { cookie: freelancerCookie },
        body: spoofForm,
      }),
    );
    expect(spoofRes.status).toBe(400);
    expect((await spoofRes.json()).error.code).toBe("INVALID_EVIDENCE_TYPE");

    // MIME mismatch (valid PNG bytes declared as application/pdf) rejected
    const mismatchForm = new FormData();
    mismatchForm.append("title", "Mismatched MIME Cert");
    mismatchForm.append("issuer", "Cloud Academy");
    mismatchForm.append("issueDate", "2026-01-10");
    mismatchForm.append(
      "file",
      new File([VALID_PNG_BYTES], "badge.pdf", { type: "application/pdf" }),
    );
    const mismatchRes = await evidencePostRoute(
      new Request("http://localhost:3000/api/verification/evidence", {
        method: "POST",
        headers: { cookie: freelancerCookie },
        body: mismatchForm,
      }),
    );
    expect(mismatchRes.status).toBe(400);
    expect((await mismatchRes.json()).error.code).toBe(
      "EVIDENCE_MIME_MISMATCH",
    );

    // > 10 MB upload rejected with 413 EVIDENCE_TOO_LARGE
    const oversized = Buffer.alloc(EVIDENCE_MAX_BYTES + 1, 0x25);
    await expect(
      uploadCompetenceEvidence(freelancer.account.id, {
        title: "Huge Portfolio PDF",
        issuer: "Big Issuer",
        issueDate: "2026-01-15",
        buffer: oversized,
        fileName: "huge.pdf",
        declaredMime: "application/pdf",
      }),
    ).rejects.toMatchObject({
      code: "EVIDENCE_TOO_LARGE",
      status: 413,
    });

    // Valid PDF upload via route succeeds and writes TempUpload (Attached) + S3 object + EVIDENCE_SUBMITTED
    const pdfForm = new FormData();
    pdfForm.append("title", "AWS Certified Developer - Associate");
    pdfForm.append("issuer", "Amazon Web Services");
    pdfForm.append("skills", "AWS, Node.js, PostgreSQL");
    pdfForm.append("issueDate", "2025-08-14");
    pdfForm.append("expiryDate", "2028-08-14");
    pdfForm.append("reference", "AWS-DVA-55821");
    pdfForm.append("issuerScore", "910/1000");
    pdfForm.append(
      "file",
      new File([VALID_PDF_BYTES], "aws-dev-cert.pdf", {
        type: "application/pdf",
      }),
    );
    const pdfRes = await evidencePostRoute(
      new Request("http://localhost:3000/api/verification/evidence", {
        method: "POST",
        headers: { cookie: freelancerCookie },
        body: pdfForm,
      }),
    );
    expect(pdfRes.status).toBe(201);
    const pdfCreated = (await pdfRes.json()) as {
      evidence: { id: string; fileMime: string; fileUrl: string; status: string };
    };
    expect(pdfCreated.evidence.fileMime).toBe("application/pdf");
    expect(pdfCreated.evidence.status).toBe("Pending");

    const pdfRow = await db.competenceEvidence.findUniqueOrThrow({
      where: { id: pdfCreated.evidence.id },
    });
    uploadedEvidenceKeys.push(pdfRow.storageKey);

    const tempRow = await db.tempUpload.findUnique({
      where: { storageKey: pdfRow.storageKey },
    });
    expect(tempRow?.status).toBe("Attached");

    // Valid PNG upload succeeds too
    const pngEvidence = await uploadCompetenceEvidence(freelancer.account.id, {
      title: "CKAD Kubernetes Badge",
      issuer: "Cloud Native Computing Foundation",
      skills: ["Kubernetes", "Docker"],
      issueDate: "2026-02-01",
      buffer: VALID_PNG_BYTES,
      fileName: "ckad-badge.png",
      declaredMime: "image/png",
    });
    const pngRow = await db.competenceEvidence.findUniqueOrThrow({
      where: { id: pngEvidence.id },
    });
    uploadedEvidenceKeys.push(pngRow.storageKey);

    // GET /api/verification/evidence returns owner's uploads
    const ownerEvidenceGet = await evidenceGetRoute(
      new Request("http://localhost:3000/api/verification/evidence", {
        headers: { cookie: freelancerCookie },
      }),
    );
    expect(ownerEvidenceGet.status).toBe(200);
    expect(
      ((await ownerEvidenceGet.json()) as { competenceEvidences: unknown[] })
        .competenceEvidences,
    ).toHaveLength(2);

    // Unauthenticated stream -> 401
    const unauthStream = await evidenceFileRoute(
      new Request(`http://localhost:3000/api/evidence/${pdfRow.id}/file`),
      { params: Promise.resolve({ id: pdfRow.id }) },
    );
    expect(unauthStream.status).toBe(401);

    // Unrelated authenticated user -> 403 FORBIDDEN and ZERO EVIDENCE_VIEWED audit events
    const forbiddenStream = await evidenceFileRoute(
      new Request(`http://localhost:3000/api/evidence/${pdfRow.id}/file`, {
        headers: { cookie: otherCookie },
      }),
      { params: Promise.resolve({ id: pdfRow.id }) },
    );
    expect(forbiddenStream.status).toBe(403);
    expect(
      await db.auditEvent.count({
        where: { action: AUDIT_ACTIONS.EVIDENCE_VIEWED, targetId: pdfRow.id },
      }),
    ).toBe(0);

    // Admin inline stream -> 200, stored sniffed MIME, nosniff, private no-store, CSP, exact bytes, EVIDENCE_VIEWED recorded
    const adminStreamRes = await evidenceFileRoute(
      new Request(`http://localhost:3000/api/evidence/${pdfRow.id}/file`, {
        headers: { cookie: adminCookie },
      }),
      { params: Promise.resolve({ id: pdfRow.id }) },
    );
    expect(adminStreamRes.status).toBe(200);
    expect(adminStreamRes.headers.get("content-type")).toBe("application/pdf");
    expect(adminStreamRes.headers.get("x-content-type-options")).toBe("nosniff");
    expect(adminStreamRes.headers.get("cache-control")).toBe(
      "private, no-store",
    );
    expect(adminStreamRes.headers.get("content-security-policy")).toContain(
      "default-src 'none'",
    );
    expect(adminStreamRes.headers.get("content-disposition")).toContain(
      'inline; filename="aws-dev-cert.pdf"',
    );
    const streamedBytes = Buffer.from(await adminStreamRes.arrayBuffer());
    expect(streamedBytes.equals(VALID_PDF_BYTES)).toBe(true);

    const adminViewAudit = await db.auditEvent.findFirst({
      where: {
        action: AUDIT_ACTIONS.EVIDENCE_VIEWED,
        actorId: admin.account.id,
        targetType: "CompetenceEvidence",
        targetId: pdfRow.id,
      },
    });
    expect(adminViewAudit).not.toBeNull();
    expect(adminViewAudit?.detail).toMatchObject({
      role: "Admin",
      storageKey: pdfRow.storageKey,
    });

    // Owner can also view own file and logs EVIDENCE_VIEWED (role: Owner)
    const ownerStreamRes = await evidenceFileRoute(
      new Request(`http://localhost:3000/api/evidence/${pngRow.id}/file`, {
        headers: { cookie: freelancerCookie },
      }),
      { params: Promise.resolve({ id: pngRow.id }) },
    );
    expect(ownerStreamRes.status).toBe(200);
    expect(ownerStreamRes.headers.get("content-type")).toBe("image/png");
    const ownerBytes = Buffer.from(await ownerStreamRes.arrayBuffer());
    expect(ownerBytes.equals(VALID_PNG_BYTES)).toBe(true);

    // Admin approves PDF, then revokes PDF; and rejects PNG — each with mandatory reason, AuditEvent, Notification, Email
    emailCapture.clear();
    const approvePdfRes = await adminEvidenceDecideRoute(
      new Request(
        `http://localhost:3000/api/admin/queue/evidence/${pdfRow.id}`,
        {
          method: "POST",
          headers: { cookie: adminCookie, "content-type": "application/json" },
          body: JSON.stringify({
            decision: "Approved",
            reason: "Credential ID verified against issuer syllabus and format.",
          }),
        },
      ),
      { params: Promise.resolve({ id: pdfRow.id }) },
    );
    expect(approvePdfRes.status).toBe(200);

    const revokePdfRes = await adminEvidenceDecideRoute(
      new Request(
        `http://localhost:3000/api/admin/queue/evidence/${pdfRow.id}`,
        {
          method: "POST",
          headers: { cookie: adminCookie, "content-type": "application/json" },
          body: JSON.stringify({
            decision: "Revoked",
            reason: "Issuer withdrew certification after compliance review.",
          }),
        },
      ),
      { params: Promise.resolve({ id: pdfRow.id }) },
    );
    expect(revokePdfRes.status).toBe(200);

    const rejectPngRes = await adminEvidenceDecideRoute(
      new Request(
        `http://localhost:3000/api/admin/queue/evidence/${pngRow.id}`,
        {
          method: "POST",
          headers: { cookie: adminCookie, "content-type": "application/json" },
          body: JSON.stringify({
            decision: "Rejected",
            reason: "Badge screenshot omits candidate full name and date.",
          }),
        },
      ),
      { params: Promise.resolve({ id: pngRow.id }) },
    );
    expect(rejectPngRes.status).toBe(200);

    const evidenceAudits = await db.auditEvent.findMany({
      where: { action: AUDIT_ACTIONS.EVIDENCE_DECIDED },
      orderBy: { at: "asc" },
    });
    expect(evidenceAudits).toHaveLength(3);
    expect(emailCapture.sent).toHaveLength(3);
    expect(
      await db.notification.count({ where: { accountId: freelancer.account.id } }),
    ).toBe(3);
  });

  it("grants +2 verified-profile credits idempotently ONCE in BOTH sequences (Active-then-Approved AND Approved-then-Active)", async () => {
    const admin = await createAdminAccount({
      email: "bonus.admin@kinetix.pk",
      password: "cobalt mountain river 2026",
      displayName: "Bonus Admin",
    });

    // Sequence A: Freelancer activates onboarding FIRST (+10), then identity is Approved (+2 -> 12)
    const seqA = await registerAccount({
      email: "seq-a.freelancer@example.pk",
      password: "emerald meadow lantern 2026",
      displayName: "Bilal Sequence A",
      role: "Freelancer",
    });

    const seqAActivation = await completeOnboardingRole(
      seqA.account.id,
      "Freelancer",
      buildFreelancerFinalData(),
    );
    expect(seqAActivation.creditsGranted).toBe(10);
    expect(seqAActivation.creditBalance).toBe(10);

    const reqA = await submitIdentityRequest(seqA.account.id, {
      reference: "MOCK-SEQA-2026",
      syntheticDeclared: true,
    });
    emailCapture.clear();
    const decidedA = await decideIdentityRequest({
      adminId: admin.account.id,
      requestId: reqA.id,
      decision: "Approved",
      reason: "Synthetic MOCK reference matches academic simulation rules.",
    });
    expect(decidedA.bonusCreditsGranted).toBe(2);
    expect(decidedA.creditBalance).toBe(12);
    expect(emailCapture.sent[0]?.html).toContain("+2 Earn-to-Bid credits");

    // Re-running completeOnboardingRole stays idempotent (still 12, never 14)
    const seqARerun = await completeOnboardingRole(
      seqA.account.id,
      "Freelancer",
    );
    expect(seqARerun.creditsGranted).toBe(0);
    expect(seqARerun.creditBalance).toBe(12);

    // Sequence B: Identity is Approved FIRST while Incomplete (0 bonus), then Freelancer finishes onboarding (+10 + +2 = 12!)
    const seqB = await registerAccount({
      email: "seq-b.freelancer@example.pk",
      password: "sapphire canyon willow 2026",
      displayName: "Zara Sequence B",
      role: "Freelancer",
    });

    const reqB = await submitIdentityRequest(seqB.account.id, {
      reference: "MOCK-SEQB-2026",
      syntheticDeclared: true,
    });
    const decidedB = await decideIdentityRequest({
      adminId: admin.account.id,
      requestId: reqB.id,
      decision: "Approved",
      reason: "Synthetic MOCK reference validated before onboarding completion.",
    });
    expect(decidedB.bonusCreditsGranted).toBe(0);
    expect(decidedB.creditBalance).toBe(0);

    const seqBActivation = await completeOnboardingRole(
      seqB.account.id,
      "Freelancer",
      buildFreelancerFinalData(),
    );
    expect(seqBActivation.creditsGranted).toBe(12);
    expect(seqBActivation.creditBalance).toBe(12);
    expect(await getCreditBalance(seqB.account.id)).toBe(12);

    // Re-running onboarding activation grants 0 (idempotent ledger eventKey)
    const seqBRerun = await completeOnboardingRole(
      seqB.account.id,
      "Freelancer",
    );
    expect(seqBRerun.creditsGranted).toBe(0);
    expect(seqBRerun.creditBalance).toBe(12);

    const bonusEvent = await db.creditEvent.findUnique({
      where: { eventKey: `verified-profile-bonus:${seqB.account.id}` },
    });
    expect(bonusEvent?.amount).toBe(2);
  });

  it("shows all 5 evidence statuses in owner history, runs credential expiry sweep + 24h temp-upload cleanup live against SeaweedFS, and registers BullMQ 6 upsertJobScheduler repeatables", async () => {
    const admin = await createAdminAccount({
      email: "housekeeping.admin@kinetix.pk",
      password: "granite summit harbor 2026",
      displayName: "Housekeeping Admin",
    });
    const freelancer = await registerAccount({
      email: "history.freelancer@example.pk",
      password: "aurora meadow compass 2026",
      displayName: "Nadia History",
      role: "Freelancer",
    });

    // Create 5 evidence items covering Pending, Approved, Rejected, Revoked, Expired
    const createCert = async (title: string, expiryDate?: string) => {
      const ev = await uploadCompetenceEvidence(freelancer.account.id, {
        title,
        issuer: "Kinetix Academic Board",
        skills: ["TypeScript"],
        issueDate: "2024-01-10",
        expiryDate: expiryDate ?? null,
        buffer: VALID_PDF_BYTES,
        fileName: `${title.toLowerCase().replace(/\s+/g, "-")}.pdf`,
        declaredMime: "application/pdf",
      });
      const row = await db.competenceEvidence.findUniqueOrThrow({
        where: { id: ev.id },
      });
      uploadedEvidenceKeys.push(row.storageKey);
      return ev;
    };

    const evPending = await createCert("Pending Cert");
    const evApproved = await createCert("Active Approved Cert", "2027-06-01");
    const evRejected = await createCert("Rejected Cert");
    const evRevoked = await createCert("Revoked Cert");
    const evToExpire = await createCert("Expired Cert", "2026-12-20");

    await decideCompetenceEvidence({
      adminId: admin.account.id,
      evidenceId: evApproved.id,
      decision: "Approved",
      reason: "Active credential verified.",
    });
    await decideCompetenceEvidence({
      adminId: admin.account.id,
      evidenceId: evRejected.id,
      decision: "Rejected",
      reason: "Document illegible on scan.",
    });
    await decideCompetenceEvidence({
      adminId: admin.account.id,
      evidenceId: evRevoked.id,
      decision: "Approved",
      reason: "Initially verified credential.",
    });
    await decideCompetenceEvidence({
      adminId: admin.account.id,
      evidenceId: evRevoked.id,
      decision: "Revoked",
      reason: "Revoked upon issuer notice.",
    });
    await decideCompetenceEvidence({
      adminId: admin.account.id,
      evidenceId: evToExpire.id,
      decision: "Approved",
      reason: "Verified prior to expiration date.",
    });

    // Run credential expiry sweep at 2026-12-21T00:15:00Z -> expires 2026-12-20 item only!
    const sweepNow = new Date("2026-12-21T00:15:00.000Z");
    const sweep1 = await runCredentialExpirySweep(sweepNow);
    expect(sweep1.expiredCount).toBe(1);
    expect(sweep1.expiredIds).toEqual([evToExpire.id]);

    // Idempotent second run expires 0
    const sweep2 = await runCredentialExpirySweep(sweepNow);
    expect(sweep2.expiredCount).toBe(0);

    const expiryAudit = await db.auditEvent.findFirst({
      where: {
        action: AUDIT_ACTIONS.EVIDENCE_EXPIRED,
        targetId: evToExpire.id,
      },
    });
    expect(expiryAudit).not.toBeNull();

    // Owner verification state exposes ALL 5 statuses with reasons
    const ownerState = await listOwnerVerificationState(freelancer.account.id);
    const byId = new Map(
      ownerState.competenceEvidences.map((item) => [item.id, item]),
    );
    expect(byId.get(evPending.id)?.status).toBe("Pending");
    expect(byId.get(evApproved.id)?.status).toBe("Approved");
    expect(byId.get(evRejected.id)?.status).toBe("Rejected");
    expect(byId.get(evRejected.id)?.reason).toBe("Document illegible on scan.");
    expect(byId.get(evRevoked.id)?.status).toBe("Revoked");
    expect(byId.get(evRevoked.id)?.reason).toBe("Revoked upon issuer notice.");
    expect(byId.get(evToExpire.id)?.status).toBe("Expired");
    expect(byId.get(evToExpire.id)?.reason).toContain("2026-12-20");

    // Also confirm GET /api/verification/identity returns the full owner state
    const signIn = await signInAccount(
      {
        email: freelancer.account.email,
        password: "aurora meadow compass 2026",
      },
      new Headers(),
    );
    const historyRes = await identityGetRoute(
      new Request("http://localhost:3000/api/verification/identity", {
        headers: { cookie: cookieHeaderValue(signIn.setCookies) },
      }),
    );
    expect(historyRes.status).toBe(200);
    const historyBody = (await historyRes.json()) as {
      competenceEvidences: { status: string }[];
    };
    expect(
      new Set(historyBody.competenceEvidences.map((item) => item.status)),
    ).toEqual(
      new Set(["Pending", "Approved", "Rejected", "Revoked", "Expired"]),
    );

    // Live SeaweedFS TempUpload cleanup test: Failed + >24h Pending deleted; fresh Pending + Attached preserved
    await ensureBuckets();
    const s3 = getS3Client();
    const bucket = getEnv().S3_BUCKET_EVIDENCE;

    const failedKey = `evidence/${freelancer.account.id}/orphan-failed.pdf`;
    const stalePendingKey = `evidence/${freelancer.account.id}/orphan-stale.pdf`;
    const freshPendingKey = `evidence/${freelancer.account.id}/fresh-pending.pdf`;
    uploadedEvidenceKeys.push(failedKey, stalePendingKey, freshPendingKey);

    for (const key of [failedKey, stalePendingKey, freshPendingKey]) {
      await s3.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: VALID_PDF_BYTES,
          ContentType: "application/pdf",
        }),
      );
    }

    await db.tempUpload.createMany({
      data: [
        {
          accountId: freelancer.account.id,
          bucket,
          storageKey: failedKey,
          status: "Failed",
          createdAt: new Date("2026-12-21T00:00:00.000Z"),
        },
        {
          accountId: freelancer.account.id,
          bucket,
          storageKey: stalePendingKey,
          status: "Pending",
          createdAt: new Date("2026-12-19T23:00:00.000Z"), // > 24h before sweepNow
        },
        {
          accountId: freelancer.account.id,
          bucket,
          storageKey: freshPendingKey,
          status: "Pending",
          createdAt: new Date("2026-12-20T22:00:00.000Z"), // < 24h before sweepNow
        },
      ],
    });

    const cleanup = await runTempUploadCleanup(sweepNow);
    expect(cleanup.cleanedCount).toBe(2);
    expect(new Set(cleanup.cleanedKeys)).toEqual(
      new Set([failedKey, stalePendingKey]),
    );
    expect(cleanup.failedKeys).toEqual([]);

    // Deleted objects are gone from SeaweedFS and DB
    await expect(
      s3.send(new HeadObjectCommand({ Bucket: bucket, Key: failedKey })),
    ).rejects.toBeDefined();
    await expect(
      s3.send(new HeadObjectCommand({ Bucket: bucket, Key: stalePendingKey })),
    ).rejects.toBeDefined();
    expect(
      await db.tempUpload.findUnique({ where: { storageKey: failedKey } }),
    ).toBeNull();
    expect(
      await db.tempUpload.findUnique({
        where: { storageKey: stalePendingKey },
      }),
    ).toBeNull();

    // Fresh pending object stays intact in both SeaweedFS and DB
    const freshHead = await s3.send(
      new HeadObjectCommand({ Bucket: bucket, Key: freshPendingKey }),
    );
    expect(freshHead.ContentLength).toBe(VALID_PDF_BYTES.byteLength);
    expect(
      await db.tempUpload.findUnique({
        where: { storageKey: freshPendingKey },
      }),
    ).not.toBeNull();

    // BullMQ 6 upsertJobScheduler smoke check against live Redis with isolated prefix
    const prefix = getTestRedisPrefix();
    const queue = new Queue(MAINTENANCE_QUEUE_NAME, {
      connection: getQueueConnection(),
      prefix,
    });
    const workerConn = createWorkerConnection();
    const worker = new Worker(
      MAINTENANCE_QUEUE_NAME,
      async (job) => processHousekeepingJob(job.name, sweepNow),
      { connection: workerConn, prefix, concurrency: 1 },
    );

    try {
      await registerHousekeepingSchedulers(queue);
      // Calling twice must remain idempotent
      await registerHousekeepingSchedulers(queue);

      const schedulers = await queue.getJobSchedulers();
      const bySchedulerId = new Map(schedulers.map((s) => [s.key, s]));
      expect(bySchedulerId.get(HOUSEKEEPING_SCHEDULERS.CREDENTIAL_EXPIRY))
        .toMatchObject({
          pattern: "15 0 * * *",
          tz: "UTC",
        });
      expect(bySchedulerId.get(HOUSEKEEPING_SCHEDULERS.TEMP_UPLOAD_CLEANUP))
        .toMatchObject({
          pattern: "0 * * * *",
          tz: "UTC",
        });

      await worker.waitUntilReady();
      const completedPromise = new Promise<string>((resolve, reject) => {
        worker.once("completed", (job) => resolve(job.name));
        worker.once("failed", (_job, err) => reject(err));
      });

      await queue.add(HOUSEKEEPING_SCHEDULERS.CREDENTIAL_EXPIRY, {});
      expect(await completedPromise).toBe(
        HOUSEKEEPING_SCHEDULERS.CREDENTIAL_EXPIRY,
      );
    } finally {
      await worker.close();
      await queue.obliterate({ force: true });
      await queue.close();
      await workerConn.quit();
      await cleanupTestRedisPrefix(prefix);
    }
  });
});
