import { NextRequest } from "next/server";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  GET as projectsGetRoute,
  POST as projectsPostRoute,
} from "@/app/api/projects/route";
import {
  GET as projectGetRoute,
  PATCH as projectPatchRoute,
} from "@/app/api/projects/[id]/route";
import { GET as diffGetRoute } from "@/app/api/projects/[id]/diff/route";
import { POST as versionsPostRoute } from "@/app/api/projects/[id]/versions/route";
import { config as proxyConfig, proxy } from "@/proxy";
import { createAdminAccount } from "@/server/admin-service";
import { AUDIT_ACTIONS } from "@/server/audit-service";
import { setBreachCheckDepsForTests } from "@/server/auth/breach-check";
import {
  confirmEmail,
  registerAccount,
  signInAccount,
} from "@/server/auth-service";
import { db, disconnectDb } from "@/server/infra/db";
import {
  createMemoryEmailTransport,
  setEmailTransportForTests,
} from "@/server/infra/email/transport";
import { completeOnboardingRole } from "@/server/onboarding-service";
import { EMPTY_PRD_CONTENT, type PrdContent } from "@/server/rules/scoping";
import {
  ScopingServiceError,
  comparePrdVersions,
  createProject,
  getOwnedPrdDraft,
  getProjectStudio,
  listOwnedProjects,
  patchProjectDraft,
  savePrdVersion,
  saveProjectDraft,
} from "@/server/scoping-service";
import { resetTestDatabase } from "../helpers/integration";

const emailCapture = createMemoryEmailTransport();

function cookieHeaderValue(setCookies: readonly string[]): string {
  return setCookies
    .map((entry) => entry.split(";")[0]?.trim())
    .filter((pair): pair is string => Boolean(pair))
    .join("; ");
}

function lastConfirmationToken(): string {
  const message = emailCapture.sent[emailCapture.sent.length - 1]!;
  const match =
    message.text.match(/\/verify-email\?token=([A-Za-z0-9_-]+)/) ??
    message.html.match(/\/verify-email\?token=([A-Za-z0-9_-]+)/);
  if (!match?.[1]) throw new Error("Expected confirmation token");
  return decodeURIComponent(match[1]);
}

interface TestAccount {
  id: string;
  cookie: string;
}

async function registerConfirmed(
  email: string,
  role: "Client" | "Freelancer",
  displayName: string,
  opts: { confirm?: boolean } = {},
): Promise<string> {
  const reg = await registerAccount({
    email,
    password: "velvet compass cedar 4419",
    displayName,
    role,
  });
  if (opts.confirm !== false) {
    await confirmEmail(lastConfirmationToken());
  }
  return reg.account.id;
}

async function signIn(email: string): Promise<string> {
  const result = await signInAccount(
    { email, password: "velvet compass cedar 4419" },
    new Headers(),
  );
  return cookieHeaderValue(result.setCookies);
}

async function activeClient(email: string, name: string): Promise<TestAccount> {
  const id = await registerConfirmed(email, "Client", name);
  await completeOnboardingRole(id, "Client", {
    classification: "Organization",
    organizationName: "Shifa Pharmacies",
    contactName: name,
    contactPhone: "+92-300-1112233",
    onboardingStep: 4,
  });
  return { id, cookie: await signIn(email) };
}

async function activeFreelancer(email: string, name: string): Promise<TestAccount> {
  const id = await registerConfirmed(email, "Freelancer", name);
  await completeOnboardingRole(id, "Freelancer", {
    headline: "Offline-first POS engineer",
    description: "Builds Kotlin POS apps with conflict-free inventory sync for pharmacies.",
    skills: ["Kotlin", "PostgreSQL"],
    categories: ["E-Commerce & POS"],
    minBudget: 100000,
    availability: "Available",
  });
  return { id, cookie: await signIn(email) };
}

function v1Content(): PrdContent {
  return {
    ...EMPTY_PRD_CONTENT,
    title: "Multi-branch pharmacy POS",
    category: "E-Commerce & POS",
    goals: "Give 6 branches one POS that keeps selling offline.\nReconcile stock to head office.",
    deliverables: "Android POS app\nBranch inventory web console",
    acceptanceCriteria: "Sales never block while offline.",
    assumptions: "Branches have intermittent 4G.",
    requiredSkills: ["Kotlin", "PostgreSQL"],
    budgetPaisa: 48_000_000,
    deadline: "2027-02-15",
    revisionAllowance: 2,
    milestones: [
      { title: "Discovery & data model", amountPaisa: 9_600_000, dueDate: "2027-01-05", acceptanceCriteria: "Signed-off ERD." },
      { title: "POS terminal & offline sync", amountPaisa: 16_800_000, dueDate: "2027-01-22", acceptanceCriteria: "Offline sale demo." },
      { title: "Inventory transfers", amountPaisa: 14_400_000, dueDate: "2027-02-05", acceptanceCriteria: "Transfers reconcile." },
      { title: "UAT & handover", amountPaisa: 7_200_000, dueDate: "2027-02-15", acceptanceCriteria: "UAT sign-off." },
    ],
  };
}

function jsonRequest(url: string, method: string, cookie: string | null, body?: unknown): Request {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (cookie) headers.cookie = cookie;
  return new Request(url, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function params(id: string) {
  return { params: Promise.resolve({ id }) };
}

async function expectScopingError(promise: Promise<unknown>, code: string) {
  await expect(promise).rejects.toSatisfy(
    (error: unknown) => error instanceof ScopingServiceError && error.code === code,
  );
}

describe("ScopeScribe canvas, paisa-exact milestones and immutable PRD versions (Ticket #12)", () => {
  beforeEach(async () => {
    await resetTestDatabase();
    emailCapture.clear();
    setEmailTransportForTests(emailCapture);
    setBreachCheckDepsForTests({
      fetchImpl: (async () => new Response("", { status: 200 })) as typeof fetch,
      onLog: () => {},
    });
  });

  afterEach(() => {
    setEmailTransportForTests(null);
    setBreachCheckDepsForTests(null);
  });

  afterAll(async () => {
    await disconnectDb();
  });

  it("lets an Active Client create a project and persist canvas drafts with a live paisa milestone check", async () => {
    const client = await activeClient("sana.client@example.pk", "Sana Malik");

    const createRes = await projectsPostRoute(
      jsonRequest("http://localhost:3000/api/projects", "POST", client.cookie, {
        title: "  Multi-branch   pharmacy POS ",
      }),
    );
    expect(createRes.status).toBe(201);
    const created = await createRes.json();
    const projectId: string = created.project.id;
    expect(created.project.title).toBe("Multi-branch pharmacy POS");
    expect(created.draft.title).toBe("Multi-branch pharmacy POS");
    expect(created.draftRevision).toBe(0);
    expect(created.versions).toEqual([]);
    expect(created.milestoneCheck.ok).toBe(false);

    const audit = await db.auditEvent.findMany({
      where: { action: AUDIT_ACTIONS.PROJECT_CREATED, targetId: projectId },
    });
    expect(audit).toHaveLength(1);
    expect(audit[0]!.actorId).toBe(client.id);

    // Save a full draft through the PATCH route.
    const saveRes = await projectPatchRoute(
      jsonRequest(`http://localhost:3000/api/projects/${projectId}`, "PATCH", client.cookie, {
        content: v1Content(),
        expectedRevision: 0,
      }),
      params(projectId),
    );
    expect(saveRes.status).toBe(200);
    const saved = await saveRes.json();
    expect(saved.draftRevision).toBe(1);
    expect(saved.milestoneCheck).toMatchObject({
      ok: true,
      sumPaisa: 48_000_000,
      budgetPaisa: 48_000_000,
      differencePaisa: 0,
    });

    // Draft persists across reloads.
    const reloadRes = await projectGetRoute(
      jsonRequest(`http://localhost:3000/api/projects/${projectId}`, "GET", client.cookie),
      params(projectId),
    );
    expect(reloadRes.status).toBe(200);
    const reloaded = await reloadRes.json();
    expect(reloaded.draft).toEqual(v1Content());
    expect(reloaded.draftRevision).toBe(1);

    // One paisa short and a milestone after the deadline are both reported.
    const broken = v1Content();
    broken.milestones[3] = { ...broken.milestones[3]!, amountPaisa: 7_199_999, dueDate: "2027-02-16" };
    const brokenStudio = await saveProjectDraft(client.id, projectId, {
      content: broken,
      expectedRevision: 1,
    });
    expect(brokenStudio.milestoneCheck.ok).toBe(false);
    expect(brokenStudio.milestoneCheck.differencePaisa).toBe(1);
    expect(brokenStudio.milestoneCheck.issues.map((issue) => issue.code).sort()).toEqual([
      "MILESTONE_DATE_AFTER_DEADLINE",
      "SUM_MISMATCH",
    ]);

    // Stale revisions conflict instead of silently overwriting.
    await expectScopingError(
      saveProjectDraft(client.id, projectId, { content: v1Content(), expectedRevision: 1 }),
      "DRAFT_CONFLICT",
    );

    // Floats as paisa and unknown keys are rejected at the route.
    const floatRes = await projectPatchRoute(
      jsonRequest(`http://localhost:3000/api/projects/${projectId}`, "PATCH", client.cookie, {
        content: { ...v1Content(), budgetPaisa: 480000.5 },
        expectedRevision: 2,
      }),
      params(projectId),
    );
    expect(floatRes.status).toBe(400);
    expect((await floatRes.json()).error.code).toBe("INVALID_PRD_CONTENT");

    // Partial patch seam (used by AI suggestion adoption, #13).
    const patched = await patchProjectDraft(client.id, projectId, {
      assumptions: "Branches have intermittent 4G.\nHead office hosts the database.",
    });
    expect(patched.draftRevision).toBe(3);
    expect(patched.draft.assumptions).toContain("Head office hosts the database.");
    expect(patched.draft.budgetPaisa).toBe(48_000_000);

    const draftSeam = await getOwnedPrdDraft(client.id, projectId);
    expect(draftSeam.draftRevision).toBe(3);
    expect(draftSeam.latestVersion).toBeNull();

    const list = await projectsGetRoute(
      jsonRequest("http://localhost:3000/api/projects", "GET", client.cookie),
    );
    expect(list.status).toBe(200);
    const listed = await list.json();
    expect(listed.projects).toHaveLength(1);
    expect(listed.projects[0]).toMatchObject({ id: projectId, latestVersionNumber: null });
  });

  it("keeps PRD drafting behind the Client onboarding and email gate, and out of reach for Admins and Freelancers", async () => {
    const unconfirmedId = await registerConfirmed("new.client@example.pk", "Client", "New Client", {
      confirm: false,
    });
    await expectScopingError(createProject(unconfirmedId, { title: "Shop app" }), "PRD_GATE_LOCKED");

    const incompleteId = await registerConfirmed("mid.client@example.pk", "Client", "Mid Client");
    await expectScopingError(createProject(incompleteId, { title: "Shop app" }), "PRD_GATE_LOCKED");

    const admin = await createAdminAccount({
      email: "admin.scope@example.pk",
      password: "harbor lantern sovereign 9912",
      displayName: "Platform Admin",
    });
    await expectScopingError(createProject(admin.account.id, { title: "Shop app" }), "PRD_GATE_LOCKED");

    const freelancer = await activeFreelancer("bilal.dev@example.pk", "Bilal Ahmed");
    const res = await projectsPostRoute(
      jsonRequest("http://localhost:3000/api/projects", "POST", freelancer.cookie, { title: "Shop app" }),
    );
    expect(res.status).toBe(403);
    expect((await res.json()).error.code).toBe("PRD_GATE_LOCKED");

    const unauth = await projectsPostRoute(
      jsonRequest("http://localhost:3000/api/projects", "POST", null, { title: "Shop app" }),
    );
    expect(unauth.status).toBe(401);

    const emptyTitle = await activeClient("titles@example.pk", "Title Tester");
    await expectScopingError(createProject(emptyTitle.id, { title: "   " }), "INVALID_INPUT");
    expect(await db.project.count()).toBe(0);
  });

  it("lets only the owning Client view or edit the project", async () => {
    const owner = await activeClient("owner@example.pk", "Owner Client");
    const otherClient = await activeClient("other@example.pk", "Other Client");
    const freelancer = await activeFreelancer("free@example.pk", "Free Lancer");
    const admin = await createAdminAccount({
      email: "admin.iso@example.pk",
      password: "harbor lantern sovereign 9912",
      displayName: "Platform Admin",
    });

    const studio = await createProject(owner.id, { title: "Clinic booking app" });
    const projectId = studio.project.id;
    await saveProjectDraft(owner.id, projectId, { content: v1Content(), expectedRevision: 0 });
    await savePrdVersion(owner.id, projectId, { expectedRevision: 1 });

    for (const outsider of [otherClient.id, freelancer.id, admin.account.id]) {
      await expectScopingError(getProjectStudio(outsider, projectId), "PROJECT_NOT_FOUND");
      await expectScopingError(
        saveProjectDraft(outsider, projectId, { content: EMPTY_PRD_CONTENT, expectedRevision: 1 }),
        "PROJECT_NOT_FOUND",
      );
      await expectScopingError(patchProjectDraft(outsider, projectId, { goals: "hijack" }), "PROJECT_NOT_FOUND");
      await expectScopingError(savePrdVersion(outsider, projectId, { expectedRevision: 1 }), "PROJECT_NOT_FOUND");
      await expectScopingError(comparePrdVersions(outsider, projectId, 1, 1), "PROJECT_NOT_FOUND");
      await expectScopingError(getOwnedPrdDraft(outsider, projectId), "PROJECT_NOT_FOUND");
      expect(await listOwnedProjects(outsider)).toEqual([]);
    }

    for (const cookie of [otherClient.cookie, freelancer.cookie]) {
      const getRes = await projectGetRoute(
        jsonRequest(`http://localhost:3000/api/projects/${projectId}`, "GET", cookie),
        params(projectId),
      );
      expect(getRes.status).toBe(404);
      const patchRes = await projectPatchRoute(
        jsonRequest(`http://localhost:3000/api/projects/${projectId}`, "PATCH", cookie, {
          content: EMPTY_PRD_CONTENT,
          expectedRevision: 1,
        }),
        params(projectId),
      );
      expect(patchRes.status).toBe(404);
      const versionRes = await versionsPostRoute(
        jsonRequest(`http://localhost:3000/api/projects/${projectId}/versions`, "POST", cookie, {
          expectedRevision: 1,
        }),
        params(projectId),
      );
      expect(versionRes.status).toBe(404);
      const diffRes = await diffGetRoute(
        new NextRequest(`http://localhost:3000/api/projects/${projectId}/diff?from=1&to=1`, {
          headers: { cookie },
        }),
        params(projectId),
      );
      expect(diffRes.status).toBe(404);
    }

    const unauthGet = await projectGetRoute(
      jsonRequest(`http://localhost:3000/api/projects/${projectId}`, "GET", null),
      params(projectId),
    );
    expect(unauthGet.status).toBe(401);

    // The owner's draft is untouched by the rejected attempts.
    const ownerView = await getProjectStudio(owner.id, projectId);
    expect(ownerView.draft).toEqual(v1Content());
    expect(ownerView.draftRevision).toBe(1);

    // Projects pages are behind the session-cookie proxy.
    expect(proxyConfig.matcher).toContain("/projects/:path*");
    const redirect = proxy(new NextRequest(`http://localhost:3000/projects/${projectId}/prd`));
    expect(redirect.status).toBe(307);
    expect(redirect.headers.get("location")).toContain("/signin?next=");
  });

  it("stores immutable PRD versions and shows the v1 to v2 diff", async () => {
    const client = await activeClient("versions@example.pk", "Version Client");
    const { project } = await createProject(client.id, { title: "Pharmacy POS" });
    const projectId = project.id;

    await saveProjectDraft(client.id, projectId, { content: v1Content(), expectedRevision: 0 });

    // Version must snapshot what the Client saw.
    await expectScopingError(savePrdVersion(client.id, projectId, { expectedRevision: 0 }), "DRAFT_CONFLICT");

    const v1 = await savePrdVersion(client.id, projectId, { expectedRevision: 1 });
    expect(v1.version).toMatchObject({ number: 1, status: "Saved" });
    expect(v1.version.content).toEqual(v1Content());
    expect(v1.studio.versions.map((v) => v.number)).toEqual([1]);
    expect(v1.studio.draftMatchesLatestVersion).toBe(true);

    // An unchanged draft cannot be saved as a new version.
    await expectScopingError(savePrdVersion(client.id, projectId, { expectedRevision: 1 }), "NO_CHANGES");

    // Edit the draft: tighter goals, extra milestone, larger budget.
    const v2Draft = v1Content();
    v2Draft.goals = "Give 6 branches one POS that keeps selling offline.\nReconcile stock to head office within 5 minutes.";
    v2Draft.budgetPaisa = 50_000_000;
    v2Draft.milestones.push({
      title: "Hypercare",
      amountPaisa: 2_000_000,
      dueDate: "2027-02-15",
      acceptanceCriteria: "Two weeks of fixes.",
    });
    const edited = await saveProjectDraft(client.id, projectId, { content: v2Draft, expectedRevision: 1 });
    expect(edited.draftMatchesLatestVersion).toBe(false);
    expect(edited.milestoneCheck.ok).toBe(true);

    const versionRes = await versionsPostRoute(
      jsonRequest(`http://localhost:3000/api/projects/${projectId}/versions`, "POST", client.cookie, {
        expectedRevision: 2,
      }),
      params(projectId),
    );
    expect(versionRes.status).toBe(201);
    const v2 = await versionRes.json();
    expect(v2.version.number).toBe(2);

    // v1 is still exactly what it was.
    const storedV1 = await db.prdVersion.findUniqueOrThrow({
      where: { projectId_number: { projectId, number: 1 } },
    });
    expect(storedV1.content).toEqual(v1Content());

    const diffRes = await diffGetRoute(
      new NextRequest(`http://localhost:3000/api/projects/${projectId}/diff?from=1&to=2`, {
        headers: { cookie: client.cookie },
      }),
      params(projectId),
    );
    expect(diffRes.status).toBe(200);
    const comparison = await diffRes.json();
    expect(comparison.from.number).toBe(1);
    expect(comparison.to.number).toBe(2);
    expect(comparison.diff.unchanged).toBe(false);
    expect(comparison.diff.changes.map((c: { field: string }) => c.field)).toEqual([
      "goals",
      "budgetPaisa",
      "milestones",
    ]);
    const goals = comparison.diff.changes[0];
    expect(goals.ops).toContainEqual({ kind: "removed", text: "Reconcile stock to head office." });
    expect(goals.ops).toContainEqual({
      kind: "added",
      text: "Reconcile stock to head office within 5 minutes.",
    });
    expect(comparison.diff.changes[1]).toMatchObject({
      before: "PKR 480,000.00",
      after: "PKR 500,000.00",
    });

    const badDiff = await diffGetRoute(
      new NextRequest(`http://localhost:3000/api/projects/${projectId}/diff?from=1&to=9`, {
        headers: { cookie: client.cookie },
      }),
      params(projectId),
    );
    expect(badDiff.status).toBe(404);
    expect((await badDiff.json()).error.code).toBe("VERSION_NOT_FOUND");

    const audits = await db.auditEvent.findMany({
      where: { action: AUDIT_ACTIONS.PRD_VERSION_SAVED, targetType: "PrdVersion" },
      orderBy: { at: "asc" },
    });
    expect(audits.map((a) => (a.detail as { number: number }).number)).toEqual([1, 2]);
    expect(audits.every((a) => a.actorId === client.id)).toBe(true);

    // Database-level immutability: content and number cannot change; rows cannot be deleted.
    await expect(
      db.prdVersion.update({
        where: { id: storedV1.id },
        data: { content: JSON.parse(JSON.stringify({ ...v1Content(), goals: "tampered" })) },
      }),
    ).rejects.toThrow(/immutable/);
    await expect(
      db.prdVersion.update({ where: { id: storedV1.id }, data: { number: 7 } }),
    ).rejects.toThrow(/immutable/);
    await expect(db.prdVersion.delete({ where: { id: storedV1.id } })).rejects.toThrow(/immutable/);

    // Status may still move (publication/screening, #16), and at most one version is Published.
    await db.prdVersion.update({ where: { id: storedV1.id }, data: { status: "Published" } });
    await expect(
      db.prdVersion.update({
        where: { projectId_number: { projectId, number: 2 } },
        data: { status: "Published" },
      }),
    ).rejects.toThrow();
  });
});
