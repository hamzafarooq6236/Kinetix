import { randomUUID } from "node:crypto";
import { db } from "@/server/infra/db";
import * as Account from "@/server/account-service";
import * as Profile from "@/server/profile-service";
import * as Verification from "@/server/verification-service";
import type { Brief } from "@/server/rules/scoping";

export const PASSWORD = "a long test passphrase";
export const newEmail = () => `${randomUUID()}@example.test`;
export const linkFor = async (email: string) => {
  const m = await db.emailMessage.findFirstOrThrow({ where: { recipient: email, link: { contains: "token=" } }, orderBy: { createdAt: "desc" } });
  return m.link!.split("token=")[1];
};
export async function makeAdmin() {
  return db.account.create({ data: { email: newEmail(), displayName: "Admin", passwordHash: "x", isAdmin: true, emailConfirmedAt: new Date() } });
}
/** Takes a real account through registration, confirmation, profile and identity approval. */
export async function makeMember(role: "Client" | "Freelancer", patch: Partial<Profile.FreelancerInput> = {}, approve = true) {
  const email = newEmail();
  const id = await Account.register({ email, displayName: role, password: PASSWORD, role });
  await Account.confirmEmail(await linkFor(email));
  if (role === "Client") await Profile.saveClientProfile(id, { displayName: role, timezone: "Asia/Karachi", classification: "Individual" });
  else await Profile.saveFreelancerProfile(id, freelancer(patch));
  if (approve) {
    await Verification.requestIdentity(id, { reference: "MOCK-TEST-001", declared: true });
    const r = await db.identityRequest.findFirstOrThrow({ where: { accountId: id } });
    await Verification.decideIdentity((await makeAdmin()).id, r.id, true, "Reviewed");
  }
  return { id, email };
}
export const freelancer = (patch: Partial<Profile.FreelancerInput> = {}): Profile.FreelancerInput => ({
  displayName: "Freelancer", timezone: "Asia/Karachi", headline: "Web developer", description: "Builds portals", skills: "React, Next.js, PostgreSQL",
  categories: ["Software development"], availability: "Available", minBudget: "", portfolioUrl: "", ...patch,
});
export const brief = (patch: Partial<Brief> = {}): Brief => ({
  title: `Event Portal ${randomUUID()}`, category: "Software development", goals: "Help society coordinators publish events and manage student registrations.", budget: 30000, deadline: "2099-02-17",
  deliverables: "Responsive web portal\nSource package", skills: "React, Next.js, PostgreSQL", revisions: 2, exclusions: "Native mobile apps", constraints: "English interface", targetUsers: "Society coordinators",
  successCriteria: "A coordinator publishes an event and exports attendance.", technical: "Next.js", references: "None supplied", dependencies: "", risks: "", communication: "", startWindow: "",
  milestones: [{ title: "Review build", amount: 10000, date: "2099-01-10", criteria: "Every listed screen is shown" }, { title: "Core portal", amount: 20000, date: "2099-02-10", criteria: "A student can register once per event" }], ...patch,
});
/** Lets a test continue past the per-account AI quota by ageing earlier jobs. */
export const ageAiJobs = (accountId: string) => db.aiCall.updateMany({ where: { accountId }, data: { startedAt: new Date(Date.now() - 16 * 60_000) } });
