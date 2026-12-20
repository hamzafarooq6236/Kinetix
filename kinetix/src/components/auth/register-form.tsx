"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Briefcase, CheckCircle2, Eye, EyeOff, UserCheck } from "lucide-react";

type PublicRole = "Client" | "Freelancer";

interface ApiErrorPayload {
  error?: {
    code?: string;
    message?: string;
  };
}

export function RegisterForm() {
  const [role, setRole] = useState<PublicRole>("Client");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [registeredEmail, setRegisteredEmail] = useState<string | null>(null);

  const charCount = password.length;
  const lengthValid = charCount >= 15 && charCount <= 128;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSubmitting(true);

    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName,
          email,
          password,
          role,
        }),
      });

      const payload = (await response.json()) as ApiErrorPayload & {
        account?: { email: string };
      };

      if (!response.ok) {
        setErrorMessage(
          payload.error?.message ?? "Unable to create account. Check your details and try again.",
        );
        return;
      }

      setRegisteredEmail(payload.account?.email ?? email.trim().toLowerCase());
    } catch {
      setErrorMessage("Network error while creating your account. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (registeredEmail) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="space-y-5"
      >
        <div className="flex items-start gap-3 rounded-lg bg-[var(--color-ok-surface)] p-4 text-[var(--color-ok)]">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div className="text-sm leading-relaxed">
            <p className="font-medium">Account created — confirmation email sent</p>
            <p className="mt-1 text-[var(--color-ink)]">
              We sent a single-use confirmation link (valid for 24 hours) to{" "}
              <span className="font-medium">{registeredEmail}</span>.
            </p>
          </div>
        </div>

        <p className="text-sm leading-relaxed text-[var(--color-muted)]">
          You can sign in right away to preview your dashboard and complete
          profile setup. Confirming your email unlocks project publication and
          matching eligibility.
        </p>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Link
            href="/signin"
            className="inline-flex items-center justify-center rounded-lg bg-[var(--color-accent)] px-4 py-2.5 text-sm font-medium text-white transition-opacity hover:opacity-90"
          >
            Continue to sign in
          </Link>
          <Link
            href="/verify-email"
            className="inline-flex items-center justify-center rounded-lg border border-[var(--color-hairline)] bg-[var(--color-surface)] px-4 py-2.5 text-sm font-medium text-[var(--color-ink)] hover:bg-[var(--color-canvas)]"
          >
            Confirmation help
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
      <fieldset className="space-y-2.5">
        <legend className="text-sm font-medium text-[var(--color-ink)]">
          Choose your starting role
        </legend>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {(
            [
              {
                value: "Client" as const,
                title: "Client",
                description: "Scope structured PRDs and match with verified talent.",
                Icon: Briefcase,
              },
              {
                value: "Freelancer" as const,
                title: "Freelancer",
                description: "Build a verified passport and receive transparent matches.",
                Icon: UserCheck,
              },
            ] as const
          ).map(({ value, title, description, Icon }) => {
            const selected = role === value;
            return (
              <label
                key={value}
                className={`flex cursor-pointer flex-col gap-1.5 rounded-xl border p-4 transition-colors ${
                  selected
                    ? "border-[var(--color-accent)] bg-[var(--color-accent-soft)]"
                    : "border-[var(--color-hairline)] bg-[var(--color-surface)] hover:bg-[var(--color-canvas)]"
                }`}
              >
                <input
                  type="radio"
                  name="role"
                  value={value}
                  checked={selected}
                  onChange={() => setRole(value)}
                  className="sr-only"
                />
                <span className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 text-sm font-medium text-[var(--color-rail)]">
                    <Icon className="h-4 w-4 text-[var(--color-accent)]" aria-hidden="true" />
                    {title}
                  </span>
                  <span
                    aria-hidden="true"
                    className={`h-3.5 w-3.5 rounded-full border ${
                      selected
                        ? "border-[var(--color-accent)] bg-[var(--color-accent)]"
                        : "border-[#d7d9e3] bg-white"
                    }`}
                  />
                </span>
                <span className="text-xs leading-relaxed text-[var(--color-muted)]">
                  {description}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="space-y-1.5">
        <label
          htmlFor="register-display-name"
          className="block text-sm font-medium text-[var(--color-ink)]"
        >
          Full name
        </label>
        <input
          id="register-display-name"
          name="displayName"
          type="text"
          autoComplete="name"
          required
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          placeholder="Amina Tariq"
          className="w-full rounded-lg border border-[var(--color-hairline)] bg-[var(--color-surface)] px-3.5 py-2.5 text-sm text-[var(--color-ink)] placeholder:text-[var(--color-muted)]/70 focus:border-[var(--color-accent)] focus:outline-none"
        />
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="register-email"
          className="block text-sm font-medium text-[var(--color-ink)]"
        >
          Email address
        </label>
        <input
          id="register-email"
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
        <div className="flex items-center justify-between">
          <label
            htmlFor="register-password"
            className="block text-sm font-medium text-[var(--color-ink)]"
          >
            Passphrase
          </label>
          <span
            className={`text-xs ${
              charCount === 0
                ? "text-[var(--color-muted)]"
                : lengthValid
                  ? "text-[var(--color-ok)]"
                  : "text-[var(--color-warn)]"
            }`}
          >
            {charCount} / 15–128 characters
          </span>
        </div>
        <div className="relative">
          <input
            id="register-password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            required
            minLength={15}
            maxLength={128}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Use a memorable 15+ character passphrase"
            aria-describedby="register-password-hint"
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
        <p
          id="register-password-hint"
          className="text-xs leading-relaxed text-[var(--color-muted)]"
        >
          15 to 128 characters. Spaces and pasted passphrases are preserved
          verbatim and checked against known data breaches.
        </p>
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
        {submitting ? "Creating account…" : `Create ${role} account`}
      </button>
    </form>
  );
}
