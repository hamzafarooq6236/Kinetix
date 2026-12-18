// Private maintenance procedure: npm run admin:create -- name@example.org "Display Name"
import { PrismaClient } from "@prisma/client";
import { hashPassword, newToken, sha256 } from "../src/server/infra/crypto";

const db = new PrismaClient();
async function main() {
  const [rawEmail, displayName] = process.argv.slice(2);
  if (!rawEmail?.includes("@") || !displayName) throw new Error('Usage: npm run admin:create -- email "Display Name"');
  const token = newToken(), email = rawEmail.trim().toLowerCase();
  await db.$transaction(async (tx) => {
    const a = await tx.account.create({ data: { email, displayName, isAdmin: true, emailConfirmedAt: new Date(), passwordHash: await hashPassword(newToken()) } });
    await tx.accountToken.create({ data: { tokenHash: sha256(token), accountId: a.id, purpose: "ResetPassword", expiresAt: new Date(Date.now() + 30 * 60_000) } });
    await tx.auditEvent.create({ data: { action: "ADMIN_PROVISIONED", targetType: "Account", targetId: a.id, reason: "Maintenance script" } });
  });
  console.log(`Administrator created. Set the password within 30 minutes: ${process.env.APP_URL}/reset?token=${token}`);
}
main().catch((e) => { console.error(e.message); process.exitCode = 1; }).finally(() => db.$disconnect());
