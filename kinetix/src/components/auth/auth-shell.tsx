import Link from "next/link";
import type { ReactNode } from "react";

interface AuthShellProps {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: AuthShellProps) {
  return (
    <div className="min-h-screen bg-[var(--color-canvas)] text-[var(--color-ink)]">
      <header className="border-b border-[var(--color-hairline)] bg-[var(--color-rail)] text-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 text-sm font-medium tracking-[0.16em] uppercase"
          >
            <span
              aria-hidden="true"
              className="inline-block h-2.5 w-2.5 rounded-full bg-[#7fd8d0]"
            />
            Kinetix
          </Link>
          <nav className="flex items-center gap-4 text-sm text-[var(--color-rail-muted)]">
            <Link
              href="/signin"
              className="transition-colors hover:text-white"
            >
              Sign in
            </Link>
            <Link
              href="/register"
              className="rounded-lg bg-white/10 px-3 py-1.5 font-medium text-white transition-colors hover:bg-white/20"
            >
              Create account
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto flex max-w-xl flex-col px-6 py-12 sm:py-16">
        <section className="rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] p-6 sm:p-8">
          <div className="mb-6">
            <h1 className="text-2xl font-medium tracking-tight text-[var(--color-rail)]">
              {title}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[var(--color-muted)]">
              {subtitle}
            </p>
          </div>
          {children}
        </section>

        {footer ? (
          <div className="mt-6 text-center text-sm text-[var(--color-muted)]">
            {footer}
          </div>
        ) : null}
      </main>
    </div>
  );
}
