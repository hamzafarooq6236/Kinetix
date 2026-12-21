import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/auth-shell";
import { SignInForm } from "@/components/auth/signin-form";
import { getCurrentSession } from "@/server/auth-service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sign in · Kinetix",
};

interface SignInPageProps {
  searchParams: Promise<{ next?: string | string[] }>;
}

export default async function SignInPage({ searchParams }: SignInPageProps) {
  const session = await getCurrentSession();
  if (session) {
    redirect(session.account.isAdmin ? "/admin/queue" : "/dashboard");
  }

  const resolvedParams = await searchParams;
  const rawNext = Array.isArray(resolvedParams.next)
    ? resolvedParams.next[0]
    : resolvedParams.next;
  const safeNext =
    rawNext && rawNext.startsWith("/") && !rawNext.startsWith("//")
      ? rawNext
      : undefined;

  return (
    <AuthShell
      activeRoute="signin"
      title="Sign in to Kinetix"
      subtitle="Enter your account email and passphrase to continue to your workspace."
      footer={
        <>
          New to Kinetix?{" "}
          <Link
            href="/register"
            className="font-medium text-[var(--color-accent-ink)] hover:underline"
          >
            Create an account
          </Link>
        </>
      }
    >
      <SignInForm nextPath={safeNext} />
    </AuthShell>
  );
}
