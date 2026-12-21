import type { Metadata } from "next";
import Link from "next/link";
import { AlertCircle } from "lucide-react";
import { AuthShell } from "@/components/auth/auth-shell";
import { ResetForm } from "@/components/auth/reset-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Reset passphrase · Kinetix",
};

interface ResetPageProps {
  searchParams: Promise<{ token?: string | string[] }>;
}

export default async function ResetPage({ searchParams }: ResetPageProps) {
  const resolved = await searchParams;
  const rawToken = Array.isArray(resolved.token)
    ? resolved.token[0]
    : resolved.token;
  const token = rawToken?.trim() ?? "";

  return (
    <AuthShell
      title="Choose a new passphrase"
      subtitle="Recovery links are single-use and valid for 30 minutes."
      footer={
        <>
          Need a fresh recovery link?{" "}
          <Link
            href="/recover"
            className="font-medium text-[var(--color-accent-ink)] hover:underline"
          >
            Request passphrase reset
          </Link>
        </>
      }
    >
      {token ? (
        <ResetForm token={token} />
      ) : (
        <div className="space-y-5">
          <div
            role="alert"
            className="flex items-start gap-3 rounded-lg border border-[#F3C7C1] bg-[var(--color-fail-surface)] p-4 text-sm text-[var(--color-fail)]"
          >
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <p className="font-medium">Reset link missing or incomplete</p>
              <p className="mt-1 text-[var(--color-ink)]">
                Open the full link from your recovery email, or request a new
                30-minute reset link below.
              </p>
            </div>
          </div>

          <Link
            href="/recover"
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-[var(--color-accent)] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[var(--color-accent-hover)]"
          >
            Request new reset link
          </Link>
        </div>
      )}
    </AuthShell>
  );
}
