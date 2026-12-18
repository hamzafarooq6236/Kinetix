"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionState } from "@/components/action-form";
import { clearSession, requireAccount, requireAdmin, sessionToken, setSession } from "@/lib/session";
import * as Account from "@/server/account-service";
import * as Ai from "@/server/ai-service";
import { db } from "@/server/infra/db";
import { UserError } from "@/server/infra/errors";
import * as Matching from "@/server/matching-service";
import * as Profile from "@/server/profile-service";
import * as Scoping from "@/server/scoping-service";
import * as Verification from "@/server/verification-service";

const text = (data: FormData, name: string) => String(data.get(name) ?? "");

/** Turns a UserError into a message for the form. Anything else is logged and stays generic. */
async function attempt(work: () => Promise<unknown>, message?: string): Promise<ActionState> {
  try {
    const result = await work();
    revalidatePath("/", "layout");
    return { message: typeof result === "string" ? result : message };
  } catch (e) {
    if (e instanceof UserError) return { error: e.message };
    console.error(e);
    return { error: "Something went wrong. Nothing was changed. Try again." };
  }
}

export async function register(_: ActionState, d: FormData) {
  const r = await attempt(() => Account.register({ email: text(d, "email"), displayName: text(d, "displayName"), password: text(d, "password"), role: text(d, "role") as "Client" }).then(() => undefined));
  if (r?.error) return r;
  redirect("/signin?notice=registered");
}
export async function signIn(_: ActionState, d: FormData) {
  const r = await attempt(async () => { await setSession(await Account.signIn(text(d, "email"), text(d, "password"))); });
  if (r?.error) return r;
  redirect("/dashboard");
}
export async function signOut() {
  const token = await sessionToken();
  if (token) await Account.signOut(token);
  await clearSession();
  redirect("/signin");
}
export const requestReset = async (_: ActionState, d: FormData) => attempt(() => Account.requestLink(text(d, "email"), "ResetPassword"), "If an account exists, a reset link is on its way. It expires in 30 minutes.");
export const requestConfirmation = async (_: ActionState, d: FormData) => attempt(() => Account.requestLink(text(d, "email"), "ConfirmEmail"), "If this address needs confirmation, a new link is on its way.");
export async function confirmEmail(_: ActionState, d: FormData) {
  const r = await attempt(() => Account.confirmEmail(text(d, "token")).then(() => undefined));
  if (r?.error) return r;
  redirect("/signin?notice=confirmed");
}
export async function resetPassword(_: ActionState, d: FormData) {
  const r = await attempt(() => Account.resetPassword(text(d, "token"), text(d, "password")));
  if (r?.error) return r;
  await clearSession();
  redirect("/signin?notice=reset");
}

export async function saveClient(_: ActionState, d: FormData) {
  const { id } = await requireAccount();
  return attempt(() => Profile.saveClientProfile(id, { displayName: text(d, "displayName"), timezone: text(d, "timezone"), classification: text(d, "classification") as "Individual", organizationName: text(d, "organizationName") }), "Client profile saved.");
}
export async function saveFreelancer(_: ActionState, d: FormData) {
  const { id } = await requireAccount();
  return attempt(() => Profile.saveFreelancerProfile(id, {
    displayName: text(d, "displayName"), timezone: text(d, "timezone"), headline: text(d, "headline"), description: text(d, "description"), skills: text(d, "skills"),
    categories: d.getAll("categories") as never, availability: text(d, "availability") as "Available", minBudget: text(d, "minBudget"), portfolioUrl: text(d, "portfolioUrl"),
  }), "Freelancer profile saved.");
}
export async function switchRole(d: FormData) {
  const { id } = await requireAccount();
  await attempt(() => Account.switchRole(id, text(d, "role") === "Client" ? "Client" : "Freelancer"));
  redirect("/dashboard");
}
export async function changeEmail(_: ActionState, d: FormData) {
  const { id } = await requireAccount();
  return attempt(() => Account.requestEmailChange(id, text(d, "newEmail"), text(d, "currentPassword")), "Open the link sent to the new address to finish the change.");
}
export async function requestIdentity(_: ActionState, d: FormData) {
  const { id } = await requireAccount();
  return attempt(() => Verification.requestIdentity(id, { reference: text(d, "reference"), declared: d.get("declared") === "on" }), "Your request is waiting for administrator review.");
}
export async function submitEvidence(_: ActionState, d: FormData) {
  const { id } = await requireAccount();
  const file = d.get("file");
  return attempt(async () => Verification.submitEvidence(id, { title: text(d, "title"), issuer: text(d, "issuer"), skills: text(d, "skills"), issueDate: text(d, "issueDate"), expiryDate: text(d, "expiryDate"), reference: text(d, "reference"), issuerScore: text(d, "issuerScore") },
    file instanceof File ? { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) } : { name: "", bytes: new Uint8Array() }), "Evidence submitted for administrator review.");
}
export async function readNotifications() {
  const { id } = await requireAccount();
  await db.notification.updateMany({ where: { accountId: id, readAt: null }, data: { readAt: new Date() } });
  revalidatePath("/", "layout");
}

export async function createProject(): Promise<ActionState> {
  const { id } = await requireAccount();
  let projectId = "";
  const r = await attempt(async () => { projectId = await Scoping.createProject(id); });
  if (r?.error) return r;
  redirect(`/projects/${projectId}`);
}
const parseBrief = (d: FormData): unknown => { if (text(d, "brief").length > 100_000) return null; try { return JSON.parse(text(d, "brief")); } catch { return null; } };
export async function saveBrief(_: ActionState, d: FormData) {
  const { id } = await requireAccount(), projectId = text(d, "projectId"), generate = d.get("intent") === "generate";
  const r = await attempt(async () => {
    await Scoping.saveBrief(id, projectId, parseBrief(d));
    if (generate) await Scoping.generatePrd(id, projectId);
  }, "Draft saved.");
  if (r?.error || !generate) return r;
  redirect(`/projects/${projectId}/prd`);
}
export async function applySuggestion(_: ActionState, d: FormData) {
  const { id } = await requireAccount();
  return attempt(() => Scoping.applySuggestion(id, text(d, "projectId"), text(d, "field"), text(d, "value")), "Added to your brief. Create a new version to include it.");
}
export async function regenerate(_: ActionState, d: FormData) {
  const { id } = await requireAccount();
  return attempt(async () => `Version ${await Scoping.generatePrd(id, text(d, "projectId"))} is ready to review.`);
}
export async function approvePrd(_: ActionState, d: FormData) {
  const { id } = await requireAccount();
  return attempt(async () => (await Scoping.approvePrd(id, text(d, "projectId"), text(d, "versionId"), d.get("acknowledged") === "on")).message);
}
export async function runMatching(_: ActionState, d: FormData) {
  const { id } = await requireAccount();
  return attempt(async () => { const r = await Matching.runMatching(id, text(d, "projectId")); return r.candidates ? `Ranking ${r.run} is ready.` : `Ranking ${r.run} found no eligible Freelancer.`; });
}
export async function confirmShortlist(_: ActionState, d: FormData) {
  const { id } = await requireAccount();
  return attempt(() => Matching.confirmShortlist(id, text(d, "projectId"), text(d, "runId")), "Shortlist confirmed. Invitations were sent.");
}
export async function decideCandidate(_: ActionState, d: FormData) {
  const { id } = await requireAccount(), decision = text(d, "decision");
  if (decision !== "Shortlisted" && decision !== "Rejected" && decision !== "Invited") return { error: "Choose a decision." };
  return attempt(() => Matching.decideCandidate(id, text(d, "projectId"), text(d, "resultId"), decision));
}

export async function decideIdentity(_: ActionState, d: FormData) {
  const { id } = await requireAdmin();
  return attempt(() => Verification.decideIdentity(id, text(d, "id"), d.get("decision") === "approve", text(d, "reason")));
}
export async function decideEvidence(_: ActionState, d: FormData) {
  const { id } = await requireAdmin(), decision = text(d, "decision");
  if (decision !== "Approved" && decision !== "Rejected" && decision !== "Revoked") return { error: "Choose a decision." };
  return attempt(() => Verification.decideEvidence(id, text(d, "id"), decision, text(d, "reason")));
}
export async function reviewHeld(_: ActionState, d: FormData) {
  const { id } = await requireAdmin();
  return attempt(() => Scoping.reviewHeld(id, text(d, "id"), d.get("decision") === "approve", text(d, "reason")));
}
export async function enforce(_: ActionState, d: FormData) {
  const { id } = await requireAdmin(), decision = text(d, "decision");
  if (decision !== "Active" && decision !== "Restricted" && decision !== "Suspended" && decision !== "Warning") return { error: "Choose a decision." };
  return attempt(() => Account.enforce(id, text(d, "id"), decision, text(d, "reason")), "Decision recorded.");
}
export async function configureFunction(_: ActionState, d: FormData) {
  const { id } = await requireAdmin();
  return attempt(() => Ai.configureFunction(id, text(d, "functionId"), { threshold: Number(text(d, "threshold") || NaN), model: text(d, "model"), reason: text(d, "reason") }), "A new configuration version is in force.");
}
export async function setBudget(_: ActionState, d: FormData) {
  const { id } = await requireAdmin();
  return attempt(() => Ai.setBudget(id, Number(text(d, "tokens") || NaN), text(d, "reason")), "Budget updated.");
}
