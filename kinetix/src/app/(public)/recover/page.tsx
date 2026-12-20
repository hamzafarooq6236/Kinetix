import type { Metadata } from "next";
import Link from "next/link";
import { requestConfirmation, requestReset } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { heading, OutboxLink, textLink } from "@/components/auth-tabs";
import { Field } from "@/components/kit";

export const metadata: Metadata = { title: "Recover access" };

export default function Recover() {
  return (
    <>
      <h1 className={heading}>Recover your account</h1>
      <p className="mt-2 mb-6 text-sm text-muted-foreground">Each link works once. You can request three in 15 minutes.</p>
      <ActionForm action={requestReset} submit="Send reset link" full>
        <Field id="reset-email" label="Email address" name="email" type="email" autoComplete="email" required />
      </ActionForm>
      <h2 className="mt-9 mb-4 border-t pt-7 text-[0.9375rem] font-semibold">Confirm your email</h2>
      <ActionForm action={requestConfirmation} submit="Send a new confirmation link" variant="outline" full>
        <Field id="confirm-email" label="Email address" name="email" type="email" autoComplete="email" required />
      </ActionForm>
      <Link href="/signin" className={textLink}>Back to sign in</Link>
      <OutboxLink />
    </>
  );
}
