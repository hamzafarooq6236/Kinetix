import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { PublicPassportView } from "@/components/passport/public-passport-view";
import { getPublicPassport } from "@/server/passport-service";

export const dynamic = "force-dynamic";

interface PublicPassportPageProps {
  params: Promise<{ id: string }>;
}

export default async function PublicPassportPage({
  params,
}: PublicPassportPageProps) {
  const { id } = await params;
  const passport = await getPublicPassport(id);

  if (!passport) {
    notFound();
  }

  return (
    <div className="min-h-screen bg-[var(--color-canvas)] text-[var(--color-ink)]">
      <a href="#passport-main" className="skip-link">
        Skip to main content
      </a>

      {/* Public folio masthead */}
      <header
        data-surface="rail"
        className="border-b border-white/10 bg-[var(--color-rail)] text-white"
      >
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-x-4 gap-y-3 px-4 py-3.5 sm:px-8">
          <Link href="/" className="flex min-h-[40px] items-center gap-3 rounded-lg">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/12">
              <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
                <path
                  d="M3 3h5v8l8-8h6L12 13l10 8h-7l-7-6v6H3z"
                  fill="#FFFFFF"
                />
              </svg>
            </span>
            <span>
              <span className="block text-sm font-medium tracking-tight text-white">
                Kinetix
              </span>
              <span className="block text-[11px] text-[var(--color-rail-muted)]">
                Public Reputation Passport
              </span>
            </span>
          </Link>

          <nav aria-label="Account" className="flex items-center gap-2">
            <Link
              href="/signin"
              className="inline-flex min-h-[40px] items-center rounded-lg border border-white/20 px-3.5 text-sm font-medium text-white transition-colors hover:bg-white/10"
            >
              Sign in
            </Link>
            <Link
              href="/register"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[var(--color-accent)] px-3.5 text-sm font-medium text-white transition-colors hover:bg-[var(--color-accent-hover)]"
            >
              Join Kinetix
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </nav>
        </div>
      </header>

      <main
        id="passport-main"
        tabIndex={-1}
        className="mx-auto max-w-4xl px-4 py-6 sm:px-8 sm:py-9"
      >
        <PublicPassportView passport={passport} />
      </main>

      <footer className="mx-auto max-w-4xl px-4 pb-10 sm:px-8">
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 border-t border-[var(--color-hairline)] pt-5 text-xs leading-relaxed text-[var(--color-muted)]">
          <p className="flex max-w-[68ch] items-start gap-1.5">
            <ShieldCheck
              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--color-accent)]"
              aria-hidden="true"
            />
            <span>
              Public Passport displays only verified active Freelancer details
              and approved unexpired credentials. Private contact details,
              source evidence files, and pending reviews are excluded.
            </span>
          </p>
          <Link
            href="/"
            className="font-medium text-[var(--color-accent-ink)] underline-offset-4 hover:underline"
          >
            Kinetix home
          </Link>
        </div>
      </footer>
    </div>
  );
}
