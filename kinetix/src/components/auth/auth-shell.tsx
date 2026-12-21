import Link from "next/link";
import type { ReactNode } from "react";

interface AuthShellProps {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
  activeRoute?: "signin" | "register";
}

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
  activeRoute,
}: AuthShellProps) {
  return (
    <div className="min-h-screen bg-[var(--color-canvas)] text-[var(--color-ink)]">
      <a href="#auth-main" className="skip-link">
        Skip to main content
      </a>

      <div
        aria-hidden="true"
        className="h-[3px] w-full"
        style={{
          backgroundImage:
            "linear-gradient(90deg, #7FD8D0 0%, #C9B8F0 52%, #5B4FD6 100%)",
        }}
      />

      <header
        data-surface="rail"
        className="border-b border-white/10 bg-[var(--color-rail)] text-white"
      >
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 sm:px-6">
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center gap-2.5 rounded-lg pr-1 text-base font-medium tracking-[-0.01em] text-white"
          >
            <span
              aria-hidden="true"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/12"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4">
                <path
                  d="M3 3h5v8l8-8h6L12 13l10 8h-7l-7-6v6H3z"
                  fill="#FFFFFF"
                />
              </svg>
            </span>
            <span>Kinetix</span>
          </Link>

          <nav
            aria-label="Account access"
            className="flex flex-wrap items-center gap-2 text-sm text-[var(--color-rail-muted)]"
          >
            <Link
              href="/signin"
              aria-current={activeRoute === "signin" ? "page" : undefined}
              className={`inline-flex min-h-[44px] items-center rounded-lg px-3 py-2 font-medium transition-colors ${
                activeRoute === "signin"
                  ? "bg-white/14 text-white"
                  : "text-[var(--color-rail-muted)] hover:bg-white/10 hover:text-white"
              }`}
            >
              Sign in
            </Link>
            <Link
              href="/register"
              aria-current={activeRoute === "register" ? "page" : undefined}
              className={`inline-flex min-h-[44px] items-center rounded-lg px-3.5 py-2 font-medium transition-colors ${
                activeRoute === "register"
                  ? "bg-[var(--color-accent)] text-white hover:bg-[var(--color-accent-hover)]"
                  : "bg-white/12 text-white hover:bg-white/20"
              }`}
            >
              Create account
            </Link>
          </nav>
        </div>
      </header>

      <main
        id="auth-main"
        tabIndex={-1}
        className="mx-auto flex max-w-xl flex-col px-4 py-8 sm:px-6 sm:py-14"
      >
        <section className="rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] p-5 sm:p-8">
          <div className="mb-6 border-b border-[var(--color-hairline)] pb-5">
            <h1 className="text-2xl font-medium tracking-[-0.02em] text-[var(--color-ink)]">
              {title}
            </h1>
            <p className="mt-2 max-w-[65ch] text-sm leading-relaxed text-[var(--color-slate)]">
              {subtitle}
            </p>
          </div>
          {children}
        </section>

        {footer ? (
          <div className="mt-6 text-center text-sm text-[var(--color-slate)]">
            {footer}
          </div>
        ) : null}
      </main>
    </div>
  );
}
