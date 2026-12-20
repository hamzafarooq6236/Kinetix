import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { NextRequest } from "next/server";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { GET as auditGetRoute } from "@/app/api/admin/audit/route";
import { GET as auditExportRoute } from "@/app/api/admin/audit/export/route";
import { POST as signinRoute } from "@/app/api/auth/signin/route";
import { proxy } from "@/proxy";
import {
  createAdminAccount,
  requireAdminSession,
} from "@/server/admin-service";
import {
  AUDIT_ACTIONS,
  AuditServiceError,
  exportAuditLogCsv,
  queryAuditLog,
  recordAuditEvent,
} from "@/server/audit-service";
import {
  AuthServiceError,
  registerAccount,
  signInAccount,
} from "@/server/auth-service";
import { setBreachCheckDepsForTests } from "@/server/auth/breach-check";
import { db, disconnectDb } from "@/server/infra/db";
import {
  createMemoryEmailTransport,
  setEmailTransportForTests,
} from "@/server/infra/email/transport";
import { resetTestDatabase } from "../helpers/integration";

const execFileAsync = promisify(execFile);

function cookieHeaderFromSetCookies(setCookies: readonly string[]): Headers {
  const pairs = setCookies
    .map((entry) => entry.split(";")[0]?.trim())
    .filter((pair): pair is string => Boolean(pair));
  return new Headers({ cookie: pairs.join("; ") });
}

describe("admin provisioning & append-only audit backbone (Ticket #6 / R01 + Module 10)", () => {
  const emailCapture = createMemoryEmailTransport();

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

  it("provisions Admin accounts with zero marketplace profiles, scrypt credential, ADMIN_PROVISIONED audit, and blocks public Admin signup", async () => {
    // Public self-registration as Admin must fail
    await expect(
      registerAccount({
        email: "self-admin@example.com",
        password: "cobalt velvet harbor 5512",
        displayName: "Self Admin",
        role: "Admin",
      }),
    ).rejects.toMatchObject({
      code: "INVALID_STARTING_ROLE",
      status: 400,
    });
    expect(await db.account.count()).toBe(0);

    // Private Admin provisioning succeeds with normalized email
    const password = "ivory compass granite 9041";
    const created = await createAdminAccount({
      email: "  Chief.Admin@Kinetix.PK  ",
      password,
      displayName: "  Ayesha   Siddiqui ",
    });

    expect(created.account.email).toBe("chief.admin@kinetix.pk");
    expect(created.account.displayName).toBe("Ayesha Siddiqui");
    expect(created.account.isAdmin).toBe(true);
    expect(created.account.emailVerified).toBe(true);
    expect(created.account.emailConfirmedAt).toBeInstanceOf(Date);
    expect(created.account.activeRole).toBeNull();
    expect(created.account.clientProfileStatus).toBeNull();
    expect(created.account.freelancerProfileStatus).toBeNull();

    // Strictly zero ClientProfile or FreelancerProfile rows
    expect(
      await db.clientProfile.findUnique({
        where: { accountId: created.account.id },
      }),
    ).toBeNull();
    expect(
      await db.freelancerProfile.findUnique({
        where: { accountId: created.account.id },
      }),
    ).toBeNull();

    // Credential stored with scrypt hash (never plaintext)
    const credential = await db.credential.findFirst({
      where: { accountId: created.account.id, providerId: "credential" },
    });
    expect(credential).not.toBeNull();
    expect(credential?.password).toBeTruthy();
    expect(credential?.password).not.toContain(password);
    expect(credential?.password).toContain(":");

    // ADMIN_PROVISIONED audit event recorded
    const provisionAudit = await db.auditEvent.findUnique({
      where: { id: created.auditEventId },
    });
    expect(provisionAudit).not.toBeNull();
    expect(provisionAudit?.action).toBe(AUDIT_ACTIONS.ADMIN_PROVISIONED);
    expect(provisionAudit?.targetType).toBe("Account");
    expect(provisionAudit?.targetId).toBe(created.account.id);
    expect(JSON.stringify(provisionAudit?.detail)).not.toContain(password);

    // Duplicate email rejected
    await expect(
      createAdminAccount({
        email: "chief.admin@kinetix.pk",
        password: "another strong passphrase 22",
        displayName: "Duplicate Admin",
      }),
    ).rejects.toMatchObject({
      code: "EMAIL_ALREADY_EXISTS",
      status: 409,
    });

    // Short passphrase rejected
    await expect(
      createAdminAccount({
        email: "short.admin@kinetix.pk",
        password: "too-short-14ch",
        displayName: "Short Admin",
      }),
    ).rejects.toMatchObject({
      code: "PASSWORD_TOO_SHORT",
      status: 400,
    });

    // Compromised passphrase rejected (simulated via local fallback)
    setBreachCheckDepsForTests({
      fetchImpl: (async () => {
        throw new Error("offline");
      }) as typeof fetch,
      onLog: () => {},
    });
    await expect(
      createAdminAccount({
        email: "breached.admin@kinetix.pk",
        password: "correct horse battery staple",
        displayName: "Breached Admin",
      }),
    ).rejects.toMatchObject({
      code: "PASSWORD_COMPROMISED",
      status: 400,
    });

    // Provisioned Admin signs in cleanly via Better Auth & signin API route
    const signInRes = await signinRoute(
      new Request("http://localhost:3000/api/auth/signin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "chief.admin@kinetix.pk",
          password,
        }),
      }),
    );
    expect(signInRes.status).toBe(200);
    const signInJson = await signInRes.json();
    expect(signInJson.account.isAdmin).toBe(true);
    expect(signInJson.account.activeRole).toBeNull();
    expect(signInJson.redirectTo).toBe("/admin/queue");
  });

  it("creates an Admin via prisma/create-admin.ts CLI using flags or env vars without printing the password", async () => {
    const cliPassword = "marble lantern orchard 7742";
    const { stdout, stderr } = await execFileAsync(
      "npx",
      [
        "tsx",
        "--conditions=react-server",
        "prisma/create-admin.ts",
        "--email",
        "cli.admin@kinetix.pk",
        "--name",
        "CLI Provisioned Admin",
        "--password",
        cliPassword,
      ],
      {
        cwd: process.cwd(),
        env: {
          ...process.env,
          DATABASE_URL: process.env.TEST_DATABASE_URL,
        },
      },
    );

    expect(stdout).toContain("cli.admin@kinetix.pk");
    expect(stdout).not.toContain(cliPassword);
    expect(stderr).not.toContain(cliPassword);

    const adminRow = await db.account.findUnique({
      where: { email: "cli.admin@kinetix.pk" },
      include: { clientProfile: true, freelancerProfile: true },
    });
    expect(adminRow?.isAdmin).toBe(true);
    expect(adminRow?.emailVerified).toBe(true);
    expect(adminRow?.activeRole).toBeNull();
    expect(adminRow?.clientProfile).toBeNull();
    expect(adminRow?.freelancerProfile).toBeNull();

    // Env-var mode also works cleanly
    const envPassword = "copper horizon bridge 6109";
    const envRun = await execFileAsync(
      "npx",
      ["tsx", "--conditions=react-server", "prisma/create-admin.ts"],
      {
        cwd: process.cwd(),
        env: {
          ...process.env,
          DATABASE_URL: process.env.TEST_DATABASE_URL,
          ADMIN_EMAIL: "env.admin@kinetix.pk",
          ADMIN_NAME: "Env Provisioned Admin",
          ADMIN_PASSWORD: envPassword,
        },
      },
    );
    expect(envRun.stdout).toContain("env.admin@kinetix.pk");
    expect(envRun.stdout).not.toContain(envPassword);
    expect(envRun.stderr).not.toContain(envPassword);
  });

  it("enforces database-level append-only immutability on AuditEvent (UPDATE and DELETE fail, TRUNCATE reset still works)", async () => {
    const event = await recordAuditEvent({
      actorId: null,
      action: "SYSTEM_CHECK_RECORDED",
      targetType: "System",
      targetId: "sys_1",
      reason: "Initial verification event",
      detail: { phase: 1 },
    });

    // UPDATE via Prisma fails at PostgreSQL trigger level
    await expect(
      db.auditEvent.update({
        where: { id: event.id },
        data: { reason: "Tampered reason" },
      }),
    ).rejects.toThrow(/append-only/i);

    // DELETE via Prisma fails at PostgreSQL trigger level
    await expect(
      db.auditEvent.delete({
        where: { id: event.id },
      }),
    ).rejects.toThrow(/append-only/i);

    // Raw SQL UPDATE and DELETE also fail
    await expect(
      db.$executeRaw`UPDATE "AuditEvent" SET "outcome" = 'Tampered' WHERE "id" = ${event.id}`,
    ).rejects.toThrow(/append-only/i);
    await expect(
      db.$executeRaw`DELETE FROM "AuditEvent" WHERE "id" = ${event.id}`,
    ).rejects.toThrow(/append-only/i);

    // Row remains completely unchanged
    const untouched = await db.auditEvent.findUniqueOrThrow({
      where: { id: event.id },
    });
    expect(untouched.reason).toBe("Initial verification event");
    expect(untouched.outcome).toBe("Success");

    // Works inside an enclosing transaction and rolls back cleanly if tx aborts
    await expect(
      db.$transaction(async (tx) => {
        await recordAuditEvent(
          {
            actorId: null,
            action: "ROLLED_BACK_EVENT",
            targetType: "System",
            targetId: "sys_rollback",
          },
          tx,
        );
        throw new Error("Force rollback");
      }),
    ).rejects.toThrow("Force rollback");
    expect(
      await db.auditEvent.count({ where: { action: "ROLLED_BACK_EVENT" } }),
    ).toBe(0);

    // resetTestDatabase() (TRUNCATE ... RESTART IDENTITY CASCADE) continues to work cleanly
    await resetTestDatabase();
    expect(await db.auditEvent.count()).toBe(0);
  });

  it("gates queryAuditLog and exportAuditLogCsv behind verified Admin + non-empty purpose, audits every view/export, and neutralizes CSV formulas", async () => {
    const admin = await createAdminAccount({
      email: "auditor@kinetix.pk",
      password: "silver valley orchard 8821",
      displayName: "Audit Officer",
    });

    const client = await registerAccount({
      email: "client.user@example.com",
      password: "amber timber harbor 4412",
      displayName: "Client User",
      role: "Client",
    });

    // Insert events containing formula payloads for CSV neutralization testing
    await recordAuditEvent({
      actorId: admin.account.id,
      action: "CUSTOM_FORMULA_TEST",
      targetType: "Evidence",
      targetId: "ev_1",
      reason: "=SUM(A1)",
      detail: { formula: "+cmd|' /C calc'!A0" },
    });
    await recordAuditEvent({
      actorId: admin.account.id,
      action: "CUSTOM_FORMULA_TEST",
      targetType: "Evidence",
      targetId: "ev_2",
      reason: "  =HYPERLINK(\"https://evil.test\",\"bad\")",
      detail: "-1+1",
    });
    await recordAuditEvent({
      actorId: admin.account.id,
      action: "CUSTOM_FORMULA_TEST",
      targetType: "Evidence",
      targetId: "ev_3",
      reason: "@SUM(1+1)",
      detail: null,
    });

    // Empty / short purpose refused without writing AUDIT_LOG_VIEWED
    await expect(
      queryAuditLog({ adminId: admin.account.id, purpose: "" }),
    ).rejects.toMatchObject({
      code: "INVALID_AUDIT_PURPOSE",
      status: 400,
    });
    await expect(
      queryAuditLog({ adminId: admin.account.id, purpose: "   abc " }),
    ).rejects.toBeInstanceOf(AuditServiceError);
    expect(
      await db.auditEvent.count({
        where: { action: AUDIT_ACTIONS.AUDIT_LOG_VIEWED },
      }),
    ).toBe(0);

    // Non-Admin actor refused with 403 ADMIN_REQUIRED
    await expect(
      queryAuditLog({
        adminId: client.account.id,
        purpose: "Unauthorized inspection attempt",
      }),
    ).rejects.toMatchObject({
      code: "ADMIN_REQUIRED",
      status: 403,
    });

    // Valid Admin view records AUDIT_LOG_VIEWED FIRST and returns matching events newest-first
    const viewed = await queryAuditLog({
      adminId: admin.account.id,
      purpose: "Quarterly security review",
      limit: 20,
    });
    expect(viewed.purpose).toBe("Quarterly security review");
    expect(viewed.events.length).toBeGreaterThanOrEqual(5);
    expect(viewed.events[0]?.action).toBe(AUDIT_ACTIONS.AUDIT_LOG_VIEWED);
    expect(viewed.events[0]?.reason).toBe("Quarterly security review");
    expect(viewed.events[0]?.actorId).toBe(admin.account.id);

    // Filtered query works and still records AUDIT_LOG_VIEWED with filters in detail
    const filtered = await queryAuditLog({
      adminId: admin.account.id,
      purpose: "Inspect evidence events",
      action: "CUSTOM_FORMULA_TEST",
      targetType: "Evidence",
    });
    expect(filtered.events).toHaveLength(3);
    const secondViewAudit = await db.auditEvent.findUniqueOrThrow({
      where: { id: filtered.auditEventId },
    });
    expect(secondViewAudit.action).toBe(AUDIT_ACTIONS.AUDIT_LOG_VIEWED);
    expect(secondViewAudit.reason).toBe("Inspect evidence events");
    expect(JSON.stringify(secondViewAudit.detail)).toContain(
      "CUSTOM_FORMULA_TEST",
    );

    // Export records AUDIT_LOG_EXPORTED and neutralizes formula cells
    const exported = await exportAuditLogCsv({
      adminId: admin.account.id,
      purpose: "Compliance archive export",
      action: "CUSTOM_FORMULA_TEST",
    });
    expect(exported.rowCount).toBe(3);

    const exportAudit = await db.auditEvent.findUniqueOrThrow({
      where: { id: exported.auditEventId },
    });
    expect(exportAudit.action).toBe(AUDIT_ACTIONS.AUDIT_LOG_EXPORTED);
    expect(exportAudit.reason).toBe("Compliance archive export");
    expect(exportAudit.actorId).toBe(admin.account.id);

    expect(exported.csv).toContain("'=SUM(A1)");
    expect(exported.csv).toContain("'@SUM(1+1)");
    expect(exported.csv).toContain("'-1+1");
    expect(exported.csv).toContain(
      "\"'  =HYPERLINK(\"\"https://evil.test\"\",\"\"bad\"\")\"",
    );
  });

  it("enforces requireAdminSession, proxy /admin protection, and /api/admin/audit HTTP status codes", async () => {
    // 1. Proxy redirects unauthenticated /admin/queue to /signin?next=%2Fadmin%2Fqueue
    const unauthAdminReq = new NextRequest("http://localhost:3000/admin/queue");
    const proxyRedirect = proxy(unauthAdminReq);
    expect(proxyRedirect.status).toBe(307);
    expect(proxyRedirect.headers.get("location")).toBe(
      "http://localhost:3000/signin?next=%2Fadmin%2Fqueue",
    );

    // 2. Unauthenticated API calls return 401
    await expect(requireAdminSession(new Headers())).rejects.toMatchObject({
      code: "UNAUTHORIZED",
      status: 401,
    });
    const unauthAuditRes = await auditGetRoute(
      new Request("http://localhost:3000/api/admin/audit?purpose=Reviewing"),
    );
    expect(unauthAuditRes.status).toBe(401);

    // 3. Non-Admin (Client) receives 403 ADMIN_REQUIRED from requireAdminSession and /api/admin/audit*
    const clientPassword = "cedar summit lantern 3319";
    await registerAccount({
      email: "normal.client@example.com",
      password: clientPassword,
      displayName: "Normal Client",
      role: "Client",
    });
    const clientSignIn = await signInAccount(
      { email: "normal.client@example.com", password: clientPassword },
      new Headers(),
    );
    const clientCookieHeaders = cookieHeaderFromSetCookies(
      clientSignIn.setCookies,
    );

    await expect(
      requireAdminSession(clientCookieHeaders),
    ).rejects.toBeInstanceOf(AuthServiceError);
    await expect(requireAdminSession(clientCookieHeaders)).rejects.toMatchObject(
      {
        code: "ADMIN_REQUIRED",
        status: 403,
      },
    );

    const forbiddenAuditRes = await auditGetRoute(
      new Request(
        "http://localhost:3000/api/admin/audit?purpose=Client+attempting+audit",
        { headers: clientCookieHeaders },
      ),
    );
    expect(forbiddenAuditRes.status).toBe(403);
    const forbiddenJson = await forbiddenAuditRes.json();
    expect(forbiddenJson.error.code).toBe("ADMIN_REQUIRED");

    const forbiddenExportRes = await auditExportRoute(
      new Request(
        "http://localhost:3000/api/admin/audit/export?purpose=Client+attempting+export",
        { headers: clientCookieHeaders },
      ),
    );
    expect(forbiddenExportRes.status).toBe(403);

    // 4. Provisioned Admin passes requireAdminSession, proxy, /api/admin/audit, and /api/admin/audit/export
    const adminPassword = "granite meadow harbor 5520";
    const admin = await createAdminAccount({
      email: "ops.admin@kinetix.pk",
      password: adminPassword,
      displayName: "Operations Admin",
    });
    const adminSignIn = await signInAccount(
      { email: "ops.admin@kinetix.pk", password: adminPassword },
      new Headers(),
    );
    const adminCookieHeaders = cookieHeaderFromSetCookies(
      adminSignIn.setCookies,
    );

    const adminSession = await requireAdminSession(adminCookieHeaders);
    expect(adminSession.account.id).toBe(admin.account.id);
    expect(adminSession.account.isAdmin).toBe(true);

    // Proxy allows cookie-bearing /admin/queue request through
    const authAdminProxyRes = proxy(
      new NextRequest("http://localhost:3000/admin/queue", {
        headers: { cookie: adminCookieHeaders.get("cookie")! },
      }),
    );
    expect(authAdminProxyRes.status).toBe(200);

    // Missing purpose returns 400
    const missingPurposeRes = await auditGetRoute(
      new Request("http://localhost:3000/api/admin/audit", {
        headers: adminCookieHeaders,
      }),
    );
    expect(missingPurposeRes.status).toBe(400);

    // Valid GET /api/admin/audit returns 200 + events and records AUDIT_LOG_VIEWED
    const okAuditRes = await auditGetRoute(
      new Request(
        "http://localhost:3000/api/admin/audit?purpose=Verifying+new+admin+setup",
        { headers: adminCookieHeaders },
      ),
    );
    expect(okAuditRes.status).toBe(200);
    const okAuditJson = await okAuditRes.json();
    expect(okAuditJson.purpose).toBe("Verifying new admin setup");
    expect(Array.isArray(okAuditJson.events)).toBe(true);
    expect(
      okAuditJson.events.some(
        (evt: { action: string }) =>
          evt.action === AUDIT_ACTIONS.AUDIT_LOG_VIEWED,
      ),
    ).toBe(true);

    // Valid GET /api/admin/audit/export returns text/csv attachment and records AUDIT_LOG_EXPORTED
    const okExportRes = await auditExportRoute(
      new Request(
        "http://localhost:3000/api/admin/audit/export?purpose=Weekly+audit+export",
        { headers: adminCookieHeaders },
      ),
    );
    expect(okExportRes.status).toBe(200);
    expect(okExportRes.headers.get("content-type")).toContain("text/csv");
    expect(okExportRes.headers.get("content-disposition")).toContain(
      "attachment;",
    );
    const csvBody = await okExportRes.text();
    expect(csvBody.startsWith("id,at,actorId,action,targetType,targetId,outcome,reason,detail")).toBe(
      true,
    );
    expect(csvBody).toContain(AUDIT_ACTIONS.ADMIN_PROVISIONED);
  });
});
