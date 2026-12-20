import { DeleteObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";
import { NextRequest } from "next/server";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { GET as onboardingGetRoute, PATCH as onboardingPatchRoute, POST as onboardingPostRoute } from "@/app/api/onboarding/route";
import { POST as avatarUploadRoute } from "@/app/api/avatars/route";
import { GET as avatarStreamRoute } from "@/app/api/avatars/[accountId]/route";
import { proxy } from "@/proxy";
import { setBreachCheckDepsForTests } from "@/server/auth/breach-check";
import {
  confirmEmail,
  registerAccount,
  signInAccount,
} from "@/server/auth-service";
import {
  AvatarServiceError,
  getAuthorizedAvatarStream,
  uploadAvatar,
} from "@/server/avatar-service";
import {
  getCreditBalance,
  grantCreditsIdempotent,
} from "@/server/credit-service";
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
  getDashboardGateState,
  getOnboardingState,
  saveOnboardingDraft,
  verifyCanCreateOrPublishPrd,
  verifyEligibleForMatching,
} from "@/server/onboarding-service";
import { buildCreditEventKey } from "@/server/rules/credits";
import { resetTestDatabase } from "../helpers/integration";

const VALID_PNG_BYTES = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

const VALID_JPEG_BYTES = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01,
  0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00, 0xff, 0xd9,
]);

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

describe("onboarding, soft-gate credits & S3 avatar integration (Ticket #7)", () => {
  const emailCapture = createMemoryEmailTransport();
  const uploadedS3Keys: string[] = [];

  beforeEach(async () => {
    await resetTestDatabase();
    emailCapture.clear();
    uploadedS3Keys.length = 0;
    setEmailTransportForTests(emailCapture);
    setBreachCheckDepsForTests({
      fetchImpl: (async () => new Response("", { status: 200 })) as typeof fetch,
      onLog: () => {},
    });
  });

  afterEach(async () => {
    setEmailTransportForTests(null);
    setBreachCheckDepsForTests(null);

    if (uploadedS3Keys.length > 0) {
      const s3 = getS3Client();
      const bucket = getEnv().S3_BUCKET_AVATARS;
      for (const key of uploadedS3Keys) {
        await s3
          .send(new DeleteObjectCommand({ Bucket: bucket, Key: key }))
          .catch(() => {});
      }
      uploadedS3Keys.length = 0;
    }
  });

  afterAll(async () => {
    await disconnectDb();
  });

  it("saves Client onboarding drafts step-by-step, keeps role Incomplete until required fields pass, and enforces service-layer PRD gate", async () => {
    const reg = await registerAccount({
      email: "hira.client@example.pk",
      password: "cedar lantern harbor 2026",
      displayName: "Hira Saeed",
      role: "Client",
    });
    const accountId = reg.account.id;

    // Initial gate state: 1/4, Incomplete, PRD drafting locked for both email & onboarding
    const initialGate = await getDashboardGateState(accountId);
    expect(initialGate.progress.completedSteps).toBe(1);
    expect(initialGate.progress.totalSteps).toBe(4);
    expect(initialGate.roleStatus).toBe("Incomplete");
    expect(initialGate.prdGate).toMatchObject({
      allowed: false,
      code: "EMAIL_UNVERIFIED",
    });
    expect(initialGate.lockedReasons.map((r) => r.code)).toEqual([
      "EMAIL_UNVERIFIED",
      "CLIENT_ONBOARDING_INCOMPLETE",
    ]);

    // Save partial Step 1 ("Save & finish later") without contactName yet
    const step1 = await saveOnboardingDraft(accountId, "Client", {
      classification: "Organization",
      organizationName: "Indus Retail Labs",
      organizationBio: "Retail POS engineering team",
      onboardingStep: 2,
    });
    expect(step1.profileStatus).toBe("Incomplete");
    expect(step1.progress.completedSteps).toBe(1);
    expect(step1.progress.canActivate).toBe(false);

    // Attempting activation before contactName is filled rejects & keeps Incomplete
    await expect(
      completeOnboardingRole(accountId, "Client"),
    ).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof OnboardingServiceError &&
        err.code === "ONBOARDING_INCOMPLETE",
    );

    const stillIncomplete = await db.clientProfile.findUnique({
      where: { accountId },
    });
    expect(stillIncomplete?.status).toBe("Incomplete");
    expect(stillIncomplete?.activatedAt).toBeNull();

    // Save Step 2 (contactName) -> now 2/4 and ready to activate even while email is unconfirmed (soft gate!)
    const step2 = await saveOnboardingDraft(accountId, "Client", {
      contactName: "Hira Saeed",
      contactPhone: "+92-300-5550199",
      onboardingStep: 3,
    });
    expect(step2.profileStatus).toBe("Incomplete");
    expect(step2.progress.completedSteps).toBe(2);
    expect(step2.progress.canActivate).toBe(true);

    // Activate Client profile while email is still unverified
    const activated = await completeOnboardingRole(accountId, "Client");
    expect(activated.activated).toBe(true);
    expect(activated.profileStatus).toBe("Active");
    expect(activated.creditsGranted).toBe(0);

    // Service-layer PRD gate still blocks because email is unconfirmed
    expect(await verifyCanCreateOrPublishPrd(accountId)).toMatchObject({
      allowed: false,
      code: "EMAIL_UNVERIFIED",
    });

    const afterActivateGate = await getDashboardGateState(accountId);
    expect(afterActivateGate.progress.completedSteps).toBe(3);
    expect(afterActivateGate.roleStatus).toBe("Active");

    // Confirm email -> service-layer PRD gate now PASSES and dashboard reaches 4/4
    const mail = emailCapture.sent[0]!;
    await confirmEmail(extractTokenFromEmail(mail.text, mail.html));

    expect(await verifyCanCreateOrPublishPrd(accountId)).toEqual({
      allowed: true,
    });

    const finalGate = await getDashboardGateState(accountId);
    expect(finalGate.progress.completedSteps).toBe(4);
    expect(finalGate.prdGate).toEqual({ allowed: true });
    expect(finalGate.lockedReasons).toEqual([]);
  });

  it("activates Freelancer onboarding, grants +10 credits idempotently once, enforces credit cap 20, and gates matching eligibility", async () => {
    const reg = await registerAccount({
      email: "bilal.freelancer@example.pk",
      password: "maple bridge compass 4481",
      displayName: "Bilal Ahmed",
      role: "Freelancer",
    });
    const accountId = reg.account.id;

    // Step 1 partial save ("Save & finish later") keeps Incomplete and 0 credits
    await saveOnboardingDraft(accountId, "Freelancer", {
      headline: "Full-Stack TypeScript & PostgreSQL Architect",
      description:
        "Eight years building reliable Next.js, Node.js, and PostgreSQL web applications for regional commerce teams.",
      onboardingStep: 2,
    });

    expect(await getCreditBalance(accountId)).toBe(0);
    await expect(
      completeOnboardingRole(accountId, "Freelancer"),
    ).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof OnboardingServiceError &&
        err.code === "ONBOARDING_INCOMPLETE",
    );

    // Matching gate rejects unconfirmed/incomplete Freelancer
    expect(await verifyEligibleForMatching(accountId)).toMatchObject({
      allowed: false,
      code: "EMAIL_UNVERIFIED",
    });

    // Confirm email first, verify gate still rejects FREELANCER_ONBOARDING_INCOMPLETE
    const mail = emailCapture.sent[0]!;
    await confirmEmail(extractTokenFromEmail(mail.text, mail.html));
    expect(await verifyEligibleForMatching(accountId)).toMatchObject({
      allowed: false,
      code: "FREELANCER_ONBOARDING_INCOMPLETE",
    });

    // Complete Freelancer onboarding with remaining required fields -> flips to Active + grants +10 credits ONCE
    const activation = await completeOnboardingRole(accountId, "Freelancer", {
      skills: ["TypeScript", "Next.js", "PostgreSQL"],
      categories: ["Web & Full-Stack", "FinTech & Payments"],
      minBudget: 180000,
      availability: "Available",
      portfolioUrl: "https://bilal-ahmed.example.pk",
      onboardingStep: 4,
    });

    expect(activation.activated).toBe(true);
    expect(activation.alreadyActive).toBe(false);
    expect(activation.profileStatus).toBe("Active");
    expect(activation.creditsGranted).toBe(10);
    expect(activation.creditBalance).toBe(10);

    // Matching gate now PASSES
    expect(await verifyEligibleForMatching(accountId)).toEqual({
      allowed: true,
    });

    // Re-running activation is strictly idempotent (0 additional credits, still 1 ledger row)
    const repeatActivation = await completeOnboardingRole(
      accountId,
      "Freelancer",
    );
    expect(repeatActivation.activated).toBe(true);
    expect(repeatActivation.alreadyActive).toBe(true);
    expect(repeatActivation.creditsGranted).toBe(0);
    expect(repeatActivation.creditBalance).toBe(10);

    // Repeating grantCreditsIdempotent with the exact same eventKey is a no-op
    const duplicateGrant = await grantCreditsIdempotent({
      accountId,
      kind: "freelancer-activation",
      amount: 10,
      eventKey: buildCreditEventKey("freelancer-activation", accountId),
    });
    expect(duplicateGrant.granted).toBe(false);
    expect(duplicateGrant.amountGranted).toBe(0);
    expect(duplicateGrant.balance).toBe(10);

    const activationEvents = await db.creditEvent.findMany({
      where: { accountId },
    });
    expect(activationEvents).toHaveLength(1);

    // Hard cap 20 enforced across subsequent distinct grants
    const bonusGrant = await grantCreditsIdempotent({
      accountId,
      kind: "verified-profile-bonus",
      amount: 2,
      eventKey: buildCreditEventKey("verified-profile-bonus", accountId),
    });
    expect(bonusGrant.granted).toBe(true);
    expect(bonusGrant.amountGranted).toBe(2);
    expect(bonusGrant.balance).toBe(12);

    const clampedGrant = await grantCreditsIdempotent({
      accountId,
      kind: "project-completion",
      amount: 15,
      eventKey: `project-completion:${accountId}:proj_1`,
    });
    expect(clampedGrant.granted).toBe(true);
    expect(clampedGrant.amountGranted).toBe(8);
    expect(clampedGrant.balance).toBe(20);
    expect(clampedGrant.capped).toBe(true);

    const overCapGrant = await grantCreditsIdempotent({
      accountId,
      kind: "project-completion",
      amount: 5,
      eventKey: `project-completion:${accountId}:proj_2`,
    });
    expect(overCapGrant.granted).toBe(false);
    expect(overCapGrant.amountGranted).toBe(0);
    expect(overCapGrant.balance).toBe(20);
    expect(await getCreditBalance(accountId)).toBe(20);

    // Switching availability to Unavailable excludes from matching
    await saveOnboardingDraft(accountId, "Freelancer", {
      availability: "Unavailable",
    });
    expect(await verifyEligibleForMatching(accountId)).toMatchObject({
      allowed: false,
      code: "FREELANCER_UNAVAILABLE",
    });
  });

  it("verifies avatar magic bytes (rejecting spoofed .png & oversized payloads), stores in SeaweedFS S3, and enforces authorized streaming", async () => {
    const owner = await registerAccount({
      email: "sana.avatar@example.pk",
      password: "silver river canyon 9812",
      displayName: "Sana Tariq",
      role: "Freelancer",
    });
    const other = await registerAccount({
      email: "zain.viewer@example.pk",
      password: "golden valley summit 4123",
      displayName: "Zain Raza",
      role: "Client",
    });

    // Reject spoofed .png containing plain HTML/script bytes
    await expect(
      uploadAvatar(owner.account.id, {
        buffer: Buffer.from("<html><script>alert(1)</script></html>", "utf8"),
        declaredMime: "image/png",
        fileName: "avatar.png",
      }),
    ).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof AvatarServiceError && err.code === "INVALID_AVATAR_TYPE",
    );

    // Reject MIME mismatch (real JPEG bytes falsely declared as image/png)
    await expect(
      uploadAvatar(owner.account.id, {
        buffer: VALID_JPEG_BYTES,
        declaredMime: "image/png",
        fileName: "mismatch.png",
      }),
    ).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof AvatarServiceError && err.code === "AVATAR_MIME_MISMATCH",
    );

    // Reject payload > 5 MB
    const oversized = Buffer.alloc(5 * 1024 * 1024 + 1);
    VALID_PNG_BYTES.copy(oversized, 0);
    await expect(
      uploadAvatar(owner.account.id, {
        buffer: oversized,
        declaredMime: "image/png",
        fileName: "huge.png",
      }),
    ).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof AvatarServiceError && err.code === "AVATAR_TOO_LARGE",
    );

    // Upload real PNG -> stored in SeaweedFS kinetix-avatars bucket
    const uploaded = await uploadAvatar(owner.account.id, {
      buffer: VALID_PNG_BYTES,
      declaredMime: "image/png",
      fileName: "../../evil-name.png",
    });
    uploadedS3Keys.push(uploaded.avatarStorageKey);

    expect(uploaded.avatarUrl).toBe(`/api/avatars/${owner.account.id}`);
    expect(uploaded.mimeType).toBe("image/png");
    expect(uploaded.avatarStorageKey).toMatch(
      new RegExp(`^avatars/${owner.account.id}/[0-9a-f-]+\\.png$`),
    );

    // Verify object physically exists in SeaweedFS S3
    const head = await getS3Client().send(
      new HeadObjectCommand({
        Bucket: getEnv().S3_BUCKET_AVATARS,
        Key: uploaded.avatarStorageKey,
      }),
    );
    expect(head.ContentLength).toBe(VALID_PNG_BYTES.byteLength);

    // Verify Account persisted avatarStorageKey and avatarUrl
    const dbAccount = await db.account.findUnique({
      where: { id: owner.account.id },
      select: { avatarStorageKey: true, avatarUrl: true },
    });
    expect(dbAccount?.avatarStorageKey).toBe(uploaded.avatarStorageKey);
    expect(dbAccount?.avatarUrl).toBe(`/api/avatars/${owner.account.id}`);

    // Unauthenticated viewer is rejected (401)
    await expect(
      getAuthorizedAvatarStream(null, owner.account.id),
    ).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof AvatarServiceError && err.code === "UNAUTHORIZED",
    );

    // Other non-admin user is forbidden while owner's profile is still Incomplete (403)
    await expect(
      getAuthorizedAvatarStream(other.account.id, owner.account.id),
    ).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof AvatarServiceError && err.code === "FORBIDDEN",
    );

    // Owner can stream their own avatar immediately during onboarding
    const ownerStream = await getAuthorizedAvatarStream(
      owner.account.id,
      owner.account.id,
    );
    expect(ownerStream.mimeType).toBe("image/png");
    const streamedBuffer = Buffer.from(
      await new Response(ownerStream.stream).arrayBuffer(),
    );
    expect(streamedBuffer.equals(VALID_PNG_BYTES)).toBe(true);

    // Once owner's profile is Active, another active marketplace user can view the avatar
    await completeOnboardingRole(owner.account.id, "Freelancer", {
      headline: "Mobile & Kotlin Offline-First Specialist",
      description:
        "Designing resilient Android POS apps with encrypted offline storage and real-time sync pipelines.",
      skills: ["Kotlin", "Offline-first Sync"],
      categories: ["Mobile Apps"],
      minBudget: 250000,
      availability: "Available",
    });

    const otherStream = await getAuthorizedAvatarStream(
      other.account.id,
      owner.account.id,
    );
    expect(otherStream.mimeType).toBe("image/png");
    const otherBytes = Buffer.from(
      await new Response(otherStream.stream).arrayBuffer(),
    );
    expect(otherBytes.equals(VALID_PNG_BYTES)).toBe(true);
  });

  it("handles thin HTTP routes (/api/onboarding, /api/avatars, /api/avatars/[accountId]) and proxy protection on /onboarding", async () => {
    // Proxy redirects unauthenticated /onboarding to /signin?next=%2Fonboarding
    const unauthReq = new NextRequest("http://localhost:3000/onboarding");
    const unauthRes = proxy(unauthReq);
    expect(unauthRes.status).toBe(307);
    expect(unauthRes.headers.get("location")).toBe(
      "http://localhost:3000/signin?next=%2Fonboarding",
    );

    // Register and sign in a Freelancer
    const reg = await registerAccount({
      email: "farah.routes@example.pk",
      password: "cobalt timber orchard 7711",
      displayName: "Farah Iqbal",
      role: "Freelancer",
    });
    const signIn = await signInAccount(
      {
        email: "farah.routes@example.pk",
        password: "cobalt timber orchard 7711",
      },
      new Headers(),
    );
    const cookie = cookieHeaderValue(signIn.setCookies);

    // Proxy allows authenticated /onboarding through
    const authOnboardingReq = new NextRequest("http://localhost:3000/onboarding", {
      headers: { cookie },
    });
    expect(proxy(authOnboardingReq).status).toBe(200);

    // GET /api/onboarding returns initial state
    const getRes = await onboardingGetRoute(
      new Request("http://localhost:3000/api/onboarding", {
        headers: { cookie },
      }),
    );
    expect(getRes.status).toBe(200);
    const getPayload = await getRes.json();
    expect(getPayload.role).toBe("Freelancer");
    expect(getPayload.profileStatus).toBe("Incomplete");
    expect(getPayload.progress.completedSteps).toBe(0);

    // PATCH /api/onboarding saves draft fields
    const patchRes = await onboardingPatchRoute(
      new Request("http://localhost:3000/api/onboarding", {
        method: "PATCH",
        headers: {
          cookie,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          role: "Freelancer",
          stepData: {
            headline: "Principal Product Designer & Design Systems",
            description:
              "Crafting accessible civic and fintech interfaces, interactive prototypes, and tokenized design systems.",
            skills: ["Figma", "UI Systems"],
            categories: ["Design & Product"],
            minBudget: 200000,
            onboardingStep: 3,
          },
        }),
      }),
    );
    expect(patchRes.status).toBe(200);
    const patchPayload = await patchRes.json();
    expect(patchPayload.profileStatus).toBe("Incomplete");
    expect(patchPayload.progress.canActivate).toBe(true);

    // POST /api/avatars uploads valid JPEG via multipart FormData
    const formData = new FormData();
    formData.append(
      "file",
      new File([VALID_JPEG_BYTES], "portrait.jpg", { type: "image/jpeg" }),
    );
    const uploadRes = await avatarUploadRoute(
      new Request("http://localhost:3000/api/avatars", {
        method: "POST",
        headers: { cookie },
        body: formData,
      }),
    );
    expect(uploadRes.status).toBe(201);
    const uploadPayload = await uploadRes.json();
    expect(uploadPayload.avatarUrl).toBe(`/api/avatars/${reg.account.id}`);
    expect(uploadPayload.mimeType).toBe("image/jpeg");

    const acctRow = await db.account.findUnique({
      where: { id: reg.account.id },
      select: { avatarStorageKey: true },
    });
    if (acctRow?.avatarStorageKey) {
      uploadedS3Keys.push(acctRow.avatarStorageKey);
    }

    // GET /api/avatars/[accountId] streams authorized image with nosniff & private cache headers
    const streamRes = await avatarStreamRoute(
      new Request(`http://localhost:3000/api/avatars/${reg.account.id}`, {
        headers: { cookie },
      }),
      { params: Promise.resolve({ accountId: reg.account.id }) },
    );
    expect(streamRes.status).toBe(200);
    expect(streamRes.headers.get("content-type")).toBe("image/jpeg");
    expect(streamRes.headers.get("x-content-type-options")).toBe("nosniff");
    expect(streamRes.headers.get("cache-control")).toBe("private, max-age=300");
    const streamed = Buffer.from(await streamRes.arrayBuffer());
    expect(streamed.equals(VALID_JPEG_BYTES)).toBe(true);

    // Unauthenticated GET /api/avatars/[accountId] returns 401
    const unauthStreamRes = await avatarStreamRoute(
      new Request(`http://localhost:3000/api/avatars/${reg.account.id}`),
      { params: Promise.resolve({ accountId: reg.account.id }) },
    );
    expect(unauthStreamRes.status).toBe(401);

    // POST /api/onboarding activates Freelancer & grants +10 credits
    const postRes = await onboardingPostRoute(
      new Request("http://localhost:3000/api/onboarding", {
        method: "POST",
        headers: {
          cookie,
          "content-type": "application/json",
        },
        body: JSON.stringify({ role: "Freelancer" }),
      }),
    );
    expect(postRes.status).toBe(200);
    const postPayload = await postRes.json();
    expect(postPayload.activated).toBe(true);
    expect(postPayload.creditsGranted).toBe(10);
    expect(postPayload.creditBalance).toBe(10);

    // Double-check state reloads cleanly with Active status & 4/4 steps
    const stateAfter = await getOnboardingState(reg.account.id, "Freelancer");
    expect(stateAfter.profileStatus).toBe("Active");
    expect(stateAfter.progress.completedSteps).toBe(4);
    expect(stateAfter.creditBalance).toBe(10);
  });
});
