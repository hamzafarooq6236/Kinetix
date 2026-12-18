import "server-only";
import { z } from "zod";
import { grant, grantVerifiedProfile } from "./credit-service";
import { audit } from "./infra/audit";
import { db } from "./infra/db";
import { UserError } from "./infra/errors";
import { splitList } from "./rules/matching";
import { CATEGORIES } from "./rules/scoping";

const validZone = (zone: string) => {
  try { new Intl.DateTimeFormat("en", { timeZone: zone }); return true; } catch { return false; }
};
const shared = {
  displayName: z.string().trim().min(1, "Enter your display name.").max(80),
  timezone: z.string().min(1).refine(validZone, "Choose a valid timezone."),
};
const client = z.object({
  ...shared,
  classification: z.enum(["Individual", "Organization"], { message: "Choose a classification." }),
  organizationName: z.string().trim().max(120).default(""),
});
const freelancer = z.object({
  ...shared,
  headline: z.string().trim().min(1, "Enter a headline.").max(120),
  description: z.string().trim().min(1, "Describe your work.").max(2000),
  skills: z.string().transform(splitList).pipe(z.array(z.string().max(40)).min(1, "Add at least one skill.").max(30, "Use at most 30 skills.")),
  categories: z.array(z.enum(CATEGORIES)).min(1, "Choose at least one work category."),
  availability: z.enum(["Available", "Limited", "Unavailable"]),
  minBudget: z.string().trim().refine((v) => v === "" || /^\d{1,12}(\.\d{1,2})?$/.test(v), "Enter a budget of zero or more.").transform((v) => v || null),
  portfolioUrl: z.string().trim().max(300).refine((v) => v === "" || /^https:\/\/\S+$/i.test(v), "Use a link that starts with https://.").transform((v) => v || null),
});
export type ClientInput = z.input<typeof client>;
export type FreelancerInput = z.input<typeof freelancer>;

function parse<S extends z.ZodTypeAny>(schema: S, input: unknown): z.output<S> {
  const r = schema.safeParse(input);
  if (!r.success) throw new UserError(r.error.issues[0].message);
  return r.data;
}

async function assertMarketplace(accountId: string) {
  const a = await db.account.findUniqueOrThrow({ where: { id: accountId } });
  if (a.isAdmin) throw new UserError("Administrator accounts cannot hold a marketplace role.");
  if (a.status !== "Active") throw new UserError("Your account access is limited. Contact support.");
}

/** Saves a complete Client profile and activates the role the first time. */
export async function saveClientProfile(accountId: string, input: ClientInput) {
  await assertMarketplace(accountId);
  const { displayName, timezone, organizationName, classification } = parse(client, input);
  await db.$transaction(async (tx) => {
    const before = await tx.clientProfile.findUnique({ where: { accountId } });
    const data = { classification, organizationName: organizationName || null, activatedAt: before?.activatedAt ?? new Date() };
    await tx.clientProfile.upsert({ where: { accountId }, create: { accountId, ...data }, update: data });
    await tx.account.update({ where: { id: accountId }, data: { displayName, timezone, ...(before?.activatedAt ? {} : { activeRole: "Client" as const }) } });
    await audit(tx, { actorId: accountId, action: before?.activatedAt ? "PROFILE_UPDATED" : "ROLE_ACTIVATED", targetType: "Account", targetId: accountId, detail: { role: "Client" } });
  });
}

/** Saves a complete Freelancer profile, activates the role and issues the one-time credit grants. */
export async function saveFreelancerProfile(accountId: string, input: FreelancerInput) {
  await assertMarketplace(accountId);
  const { displayName, timezone, ...profile } = parse(freelancer, input);
  await db.$transaction(async (tx) => {
    const before = await tx.freelancerProfile.findUnique({ where: { accountId } });
    const data = { ...profile, activatedAt: before?.activatedAt ?? new Date() };
    await tx.freelancerProfile.upsert({ where: { accountId }, create: { accountId, ...data }, update: data });
    await tx.account.update({ where: { id: accountId }, data: { displayName, timezone, ...(before?.activatedAt ? {} : { activeRole: "Freelancer" as const }) } });
    await audit(tx, { actorId: accountId, action: before?.activatedAt ? "PROFILE_UPDATED" : "ROLE_ACTIVATED", targetType: "Account", targetId: accountId, detail: { role: "Freelancer" } });
    await grant(tx, accountId, "First role activation", 10, `activation:${accountId}`);
    await grantVerifiedProfile(tx, accountId);
  });
}
