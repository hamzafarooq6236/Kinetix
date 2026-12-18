import type { Metadata } from "next";
import Link from "next/link";
import { confirmEmail } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { heading, textLink } from "@/components/auth-tabs";

export const metadata: Metadata = { title: "Confirm email" };

/** Needs a button press, so an email scanner that opens the link does not use it up. */
export default async function Confirm({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = "" } = await searchParams;
  return (
    <>
      <h1 className={heading}>Confirm your email</h1>
      <p className="mt-2 mb-6 text-sm text-muted-foreground">Confirm that you can read email at this address. The link works once.</p>
      <ActionForm action={confirmEmail} hidden={{ token: String(token) }} submit="Confirm email" full />
      <Link href="/recover" className={textLink}>Request a new link</Link>
    </>
  );
}
