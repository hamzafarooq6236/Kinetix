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
      {/* Public folio masthead */}
      <header className="border-b border-white/10 bg-[var(--color-rail)] text-white">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <Link href="/" className="flex items-center gap-3">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/12">
              <svg
                viewBox="0 0 24 24"
                className="h-4 w-4"
                aria-hidden="true"
              >
                <path
                  d="M3 3h5v8l8-8h6L12 13l10 8h-7l-7-6v6H3z"
                  fill="#FFFFFF"
                />
              </svg>
            </span>
            <div>
              <span className="block text-sm font-medium tracking-tight text-white">
                Kinetix
              </span>
              <span className="block text-[11px] text-[var(--color-rail-muted)]">
                Public Reputation Passport
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-3">
            <Link
              href="/signin"
              className="rounded-lg border border-white/15 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/10"
            >
              Sign in
            </Link>
            <Link
              href="/register"
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--color-accent)] px-3 py-1.5 text-xs font-medium text-white transition-opacity hover:opacity-90"
            >
              Join Kinetix
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-5 py-7 sm:px-8 sm:py-9">
        <PublicPassportView passport={passport} />

        <footer className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-hairline)] pt-5 text-xs text-[var(--color-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck
              className="h-3.5 w-3.5 text-[var(--color-accent)]"
              aria-hidden="true"
            />
            Public Passport displays only verified active Freelancer details and
            approved unexpired credentials. Private contact details, source
            evidence files, and pending reviews are excluded.
          </span>
          <Link
            href="/"
            className="font-medium text-[var(--color-accent)] hover:underline"
          >
            Kinetix home
          </Link>
        </footer>
      </main>
    </div>
  );
}
