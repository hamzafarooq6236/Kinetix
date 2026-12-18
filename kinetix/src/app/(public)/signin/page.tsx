import type { Metadata } from "next";
import Link from "next/link";
import { signIn } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { AuthTabs, heading, OutboxLink, textLink } from "@/components/auth-tabs";
import { Field, Notice } from "@/components/kit";

export const metadata: Metadata = { title: "Sign in" };
const NOTICES = new Map([
  ["registered", ["Check your email", "Open the confirmation link within 24 hours. You can sign in now to complete your profile."]],
  ["confirmed", ["Email confirmed", "Sign in to continue."]],
  ["reset", ["Password changed", "Every earlier session was signed out. Sign in with your new password."]],
]);

export default async function SignIn({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const notice = NOTICES.get((await searchParams).notice ?? "");
  return (
    <>
      <h1 className={heading}>Welcome back</h1>
      <p className="mt-2 text-sm text-muted-foreground">Sign in to continue your projects.</p>
      <AuthTabs current="signin" />
      {notice && <Notice tone="ok" title={notice[0]}>{notice[1]}</Notice>}
      <ActionForm action={signIn} submit="Sign in" pending="Signing in..." full>
        <Field label="Email address" name="email" type="email" autoComplete="email" required />
        <Field label="Password" name="password" type="password" autoComplete="current-password" required />
      </ActionForm>
      <Link href="/recover" className={textLink}>Forgot password or need a new confirmation link?</Link>
      <OutboxLink />
    </>
  );
}
