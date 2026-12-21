import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/auth-shell";
import { RegisterForm } from "@/components/auth/register-form";
import { getCurrentSession } from "@/server/auth-service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Create account · Kinetix",
};

export default async function RegisterPage() {
  const session = await getCurrentSession();
  if (session) {
    redirect("/dashboard");
  }

  return (
    <AuthShell
      activeRoute="register"
      title="Create your Kinetix account"
      subtitle="Start as a Client or Freelancer. You can confirm your email and finish role setup at your own pace."
      footer={
        <>
          Already have an account?{" "}
          <Link
            href="/signin"
            className="font-medium text-[var(--color-accent-ink)] hover:underline"
          >
            Sign in
          </Link>
        </>
      }
    >
      <RegisterForm />
    </AuthShell>
  );
}
