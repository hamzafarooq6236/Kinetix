"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Eye, EyeOff } from "lucide-react";

interface SignInFormProps {
  nextPath?: string;
}

interface SignInResponse {
  account?: {
    isAdmin: boolean;
    activeRole?: "Client" | "Freelancer" | "Admin" | null;
    clientProfileStatus?: "Incomplete" | "Active" | null;
    freelancerProfileStatus?: "Incomplete" | "Active" | null;
  };
  redirectTo?: string;
  error?: {
    code?: string;
    message?: string;
  };
}

export function SignInForm({ nextPath }: SignInFormProps) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSubmitting(true);

    try {
      const response = await fetch("/api/auth/signin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const payload = (await response.json()) as SignInResponse;
      if (!response.ok) {
        setErrorMessage(
          payload.error?.message ?? "Invalid email or password.",
        );
        return;
      }

      const isAdmin = Boolean(payload.account?.isAdmin);
      const activeProfileIncomplete =
        !isAdmin &&
        ((payload.account?.activeRole === "Client" &&
          payload.account.clientProfileStatus !== "Active") ||
          (payload.account?.activeRole === "Freelancer" &&
            payload.account.freelancerProfileStatus !== "Active"));

      const defaultDest = isAdmin
        ? (payload.redirectTo ?? "/admin/queue")
        : activeProfileIncomplete
          ? "/onboarding"
          : (payload.redirectTo ?? "/dashboard");
      const hasSafeNext =
        Boolean(nextPath) &&
        nextPath!.startsWith("/") &&
        !nextPath!.startsWith("//");
      const allowedNext =
        hasSafeNext &&
        (isAdmin
          ? nextPath!.startsWith("/admin")
          : !nextPath!.startsWith("/admin"));
      const destination = allowedNext ? nextPath! : defaultDest;

      router.push(destination);
      router.refresh();
    } catch {
      setErrorMessage("Network error while signing in. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
      <div className="space-y-1.5">
        <label
          htmlFor="signin-email"
          className="block text-sm font-medium text-[var(--color-ink)]"
        >
          Email address
        </label>
        <input
          id="signin-email"
          name="email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="amina@studio.pk"
          className="w-full rounded-lg border border-[var(--color-hairline)] bg-[var(--color-surface)] px-3.5 py-2.5 text-sm text-[var(--color-ink)] placeholder:text-[var(--color-muted)]/70 focus:border-[var(--color-accent)] focus:outline-none"
        />
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="signin-password"
            className="block text-sm font-medium text-[var(--color-ink)]"
          >
            Passphrase
          </label>
          <Link
            href="/recover"
            className="text-xs font-medium text-[var(--color-accent)] hover:underline"
          >
            Forgot passphrase?
          </Link>
        </div>
        <div className="relative">
          <input
            id="signin-password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter your passphrase"
            className="w-full rounded-lg border border-[var(--color-hairline)] bg-[var(--color-surface)] py-2.5 pr-11 pl-3.5 text-sm text-[var(--color-ink)] placeholder:text-[var(--color-muted)]/70 focus:border-[var(--color-accent)] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? "Hide passphrase" : "Show passphrase"}
            className="absolute inset-y-0 right-0 flex items-center px-3 text-[var(--color-muted)] hover:text-[var(--color-ink)]"
          >
            {showPassword ? (
              <EyeOff className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Eye className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {errorMessage ? (
        <div
          role="alert"
          aria-live="polite"
          className="rounded-lg bg-[var(--color-fail-surface)] px-3.5 py-2.5 text-sm text-[var(--color-fail)]"
        >
          {errorMessage}
        </div>
      ) : null}

      <button
        type="submit"
        disabled={submitting}
        className="w-full rounded-lg bg-[var(--color-accent)] px-4 py-2.5 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {submitting ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
