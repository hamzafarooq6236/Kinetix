import type { Tx } from "./infra/db";
import { lock } from "./infra/db";
import { audit } from "./infra/audit";
import { capGrant } from "./rules/credits";

export const balance = async (tx: Tx, accountId: string) => (await tx.creditEvent.aggregate({ where: { accountId }, _sum: { amount: true } }))._sum.amount ?? 0;

/** Adds credits once per originating event. A repeated event changes nothing. */
export async function grant(tx: Tx, accountId: string, kind: string, amount: number, eventKey: string) {
  await lock(tx, `credit:${accountId}`);
  if (await tx.creditEvent.findUnique({ where: { eventKey } })) return;
  const given = capGrant(amount, await balance(tx, accountId));
  await tx.creditEvent.create({ data: { accountId, kind, amount: given, eventKey } });
  await audit(tx, { actorId: accountId, action: "CREDIT_GRANTED", targetType: "Account", targetId: accountId, detail: { kind, amount: given } });
}

/** Grants the one-time +2 when a complete Freelancer profile and an approved identity first coexist. */
export async function grantVerifiedProfile(tx: Tx, accountId: string) {
  const a = await tx.account.findUniqueOrThrow({ where: { id: accountId }, include: { freelancerProfile: true } });
  if (a.identityStatus === "Approved" && a.freelancerProfile?.activatedAt) await grant(tx, accountId, "Verified complete profile", 2, `verified:${accountId}`);
}
