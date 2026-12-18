import type { Metadata } from "next";
import Link from "next/link";
import { resetPassword } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { heading, textLink } from "@/components/auth-tabs";
import { Field } from "@/components/kit";

export const metadata: Metadata = { title: "Choose a new password" };

export default async function Reset({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = "" } = await searchParams;
  return (
    <>
      <h1 className={heading}>Choose a new password</h1>
      <p className="mt-2 mb-6 text-sm text-muted-foreground">Every current session will be signed out.</p>
      <ActionForm action={resetPassword} hidden={{ token: String(token) }} submit="Change password" full>
        <Field label="New password" name="password" type="password" autoComplete="new-password" minLength={15} maxLength={128} hint="15 to 128 characters." required />
      </ActionForm>
      <Link href="/recover" className={textLink}>Request a new link</Link>
    </>
  );
}
