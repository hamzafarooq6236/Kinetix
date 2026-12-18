import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { resolveSession } from "@/server/account-service";

const COOKIE = "kinetix_session";

export const sessionToken = async () => (await cookies()).get(COOKIE)?.value;
export const currentAccount = cache(async () => resolveSession(await sessionToken()));

export async function setSession(token: string) {
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "lax", path: "/", secure: (process.env.APP_URL ?? "").startsWith("https://"), maxAge: 24 * 60 * 60 });
}
export const clearSession = async () => (await cookies()).delete(COOKIE);

/** Every protected page and action starts here. The client never supplies its own identity. */
export async function requireAccount() {
  return (await currentAccount()) ?? redirect("/signin");
}
export async function requireAdmin() {
  const account = await requireAccount();
  if (!account.isAdmin || account.status !== "Active") redirect("/dashboard");
  return account;
}
export async function requireMember() {
  const account = await requireAccount();
  if (account.isAdmin) redirect("/admin/queue");
  return account;
}
