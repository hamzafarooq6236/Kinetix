import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import { RecoverForm } from "@/components/auth/recover-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Recover access · Kinetix",
};

export default function RecoverPage() {
  return (
    <AuthShell
      title="Recover account access"
      subtitle="Enter your email address to request a single-use passphrase reset link valid for 30 minutes."
      footer={
        <>
          Remembered your passphrase?{" "}
          <Link
            href="/signin"
            className="font-medium text-[var(--color-accent-ink)] hover:underline"
          >
            Back to sign in
          </Link>
        </>
      }
    >
      <RecoverForm />
    </AuthShell>
  );
}
