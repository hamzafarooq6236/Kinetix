import Image from "next/image";
import {
  Award,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileCheck2,
  Globe,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import type { PublicPassportDto } from "@/server/passport-service";
import { CERT_POINTS, MAX_CERT_POINTS, MAX_SCORED_CERTS } from "@/server/rules/passport";

interface PublicPassportViewProps {
  passport: PublicPassportDto;
}

function initialsFromName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "KX";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

function availabilityToneClass(
  availability: PublicPassportDto["availability"],
): string {
  switch (availability) {
    case "Available":
      return "bg-[var(--color-ok-surface)] text-[var(--color-ok)]";
    case "Limited":
      return "bg-[var(--color-warn-surface)] text-[var(--color-warn)]";
    default:
      return "bg-[var(--color-neutral-surface)] text-[var(--color-slate)]";
  }
}

function badgeToneClass(tier: PublicPassportDto["badgeTier"]): string {
  switch (tier) {
    case "Platinum":
      return "bg-[var(--color-rail)] text-white";
    case "Gold":
    case "Silver":
    case "Bronze":
      return "bg-[var(--color-accent-soft)] text-[var(--color-accent-ink)]";
    default:
      return "bg-[var(--color-neutral-surface)] text-[var(--color-slate)]";
  }
}

export function PublicPassportView({ passport }: PublicPassportViewProps) {
  return (
    <div className="@container space-y-5">
      {/* Identity & Verification Folio Card */}
      <section
        aria-label="Passport identity"
        className="overflow-hidden rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)]"
      >
        <div
          aria-hidden="true"
          className="h-1 w-full"
          style={{
            backgroundImage:
              "linear-gradient(90deg, #7FD8D0 0%, #C9B8F0 52%, #5B4FD6 100%)",
          }}
        />
        <div className="p-5 sm:p-7">
          <div className="flex flex-wrap items-start justify-between gap-5">
            <div className="flex min-w-0 flex-1 items-start gap-4">
              {passport.avatarUrl ? (
                <Image
                  src={passport.avatarUrl}
                  alt={`${passport.displayName} portrait`}
                  width={72}
                  height={72}
                  unoptimized
                  className="h-14 w-14 shrink-0 rounded-full border border-[var(--color-hairline)] object-cover sm:h-[72px] sm:w-[72px]"
                />
              ) : (
                <div
                  aria-hidden="true"
                  className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[var(--color-accent-soft)] text-lg font-medium text-[var(--color-accent-ink)] sm:h-[72px] sm:w-[72px]"
                >
                  {initialsFromName(passport.displayName)}
                </div>
              )}

              <div className="min-w-0">
                <p className="text-xs text-[var(--color-muted)]">
                  Freelancer Reputation Passport
                </p>
                <h1 className="mt-0.5 text-2xl font-medium tracking-tight break-words text-[var(--color-ink)] sm:text-[26px]">
                  {passport.displayName}
                </h1>
                <p className="mt-1 text-sm break-words text-[var(--color-slate)] sm:text-[15px]">
                  {passport.headline}
                </p>

                <ul aria-label="Passport status" className="mt-3.5 flex flex-wrap items-center gap-2">
                  {passport.identityVerified ? (
                    <li className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-accent-soft)] px-3 py-1 text-xs font-medium text-[var(--color-accent-ink)]">
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      Identity verified
                    </li>
                  ) : (
                    <li className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-neutral-surface)] px-3 py-1 text-xs font-medium text-[var(--color-slate)]">
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      Identity unverified
                    </li>
                  )}

                  <li
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${availabilityToneClass(passport.availability)}`}
                  >
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    {passport.availability}
                  </li>

                  <li
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${badgeToneClass(passport.badgeTier)}`}
                  >
                    <Award className="h-3.5 w-3.5" aria-hidden="true" />
                    Badge: {passport.badgeTier}
                  </li>
                </ul>
              </div>
            </div>

            {passport.portfolioUrl ? (
              <a
                href={passport.portfolioUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[var(--color-line-strong)] bg-[var(--color-surface)] px-3.5 py-2 text-sm font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-canvas)]"
              >
                <Globe className="h-4 w-4 text-[var(--color-accent)]" aria-hidden="true" />
                <span>Portfolio</span>
                <ExternalLink className="h-3.5 w-3.5 text-[var(--color-muted)]" aria-hidden="true" />
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            ) : null}
          </div>
        </div>
      </section>

      {/* Competency, Badge & Reputation Strip (flat hairline dividers, zero nested cards) */}
      <section
        aria-label="Competency and reputation metrics"
        className="grid grid-cols-1 divide-y divide-[var(--color-hairline)] rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] @xl:grid-cols-3 @xl:divide-x @xl:divide-y-0"
      >
        <div className="min-w-0 p-5 @3xl:p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-medium text-[var(--color-muted)]">Competency score</h2>
            <Sparkles className="h-4 w-4 text-[var(--color-accent)]" aria-hidden="true" />
          </div>
          <p className="mt-2 text-3xl font-medium tracking-tight text-[var(--color-ink)] tabular-nums">
            {passport.competencyPoints}{" "}
            <span className="text-sm font-normal text-[var(--color-muted)]">pts</span>
          </p>
          <p className="mt-2 text-xs leading-relaxed text-[var(--color-muted)]">
            {passport.projectPoints} project pts ({passport.completedProjects} completed) ·{" "}
            {passport.certificatePoints} / {MAX_CERT_POINTS} certificate pts (
            {passport.scoredCertificateCount} / {MAX_SCORED_CERTS} scored)
          </p>
        </div>

        <div className="min-w-0 p-5 @3xl:p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-medium text-[var(--color-muted)]">Badge tier</h2>
            <Award className="h-4 w-4 text-[var(--color-accent)]" aria-hidden="true" />
          </div>
          <p className="mt-2 text-3xl font-medium tracking-tight text-[var(--color-ink)] tabular-nums">
            {passport.badgeTier}
          </p>
          <p className="mt-2 text-xs leading-relaxed text-[var(--color-muted)]">
            {passport.completedProjects === 0
              ? "Certificates alone never unlock a badge tier. Bronze requires 1+ completed project and 10+ points."
              : "Bronze 1/10 · Silver 3/45 · Gold 5/90 · Platinum 10/180 (projects/pts)."}
          </p>
        </div>

        <div className="min-w-0 p-5 @3xl:p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-medium text-[var(--color-muted)]">Reputation</h2>
            {passport.reputationIsDefault ? (
              <span className="rounded-full bg-[var(--color-neutral-surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--color-slate)]">
                Default baseline
              </span>
            ) : (
              <span className="rounded-full bg-[var(--color-ok-surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--color-ok)]">
                Observed
              </span>
            )}
          </div>
          <p className="mt-2 text-3xl font-medium tracking-tight text-[var(--color-ink)] tabular-nums">
            {passport.reputationScore}{" "}
            <span className="text-sm font-normal text-[var(--color-muted)]">/ 100</span>
          </p>
          <p className="mt-2 text-xs leading-relaxed text-[var(--color-muted)]">
            {passport.reputationIsDefault
              ? "Neutral default (50) shown honestly before completed project deliveries are recorded."
              : "Derived from verified completed project delivery observations."}
          </p>
        </div>
      </section>

      {/* Profile Overview, Skills & Categories */}
      <section
        aria-labelledby="passport-overview-heading"
        className="rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] p-5 sm:p-6"
      >
        <h2 id="passport-overview-heading" className="text-base font-medium text-[var(--color-ink)]">
          Profile overview &amp; expertise
        </h2>
        <p className="mt-2.5 max-w-[72ch] text-sm leading-relaxed break-words whitespace-pre-line text-[var(--color-ink)]">
          {passport.description}
        </p>

        <div className="mt-5 grid grid-cols-1 gap-5 border-t border-[var(--color-hairline)] pt-5 @lg:grid-cols-2">
          <div>
            <h3 className="text-xs font-medium text-[var(--color-muted)]">Skills</h3>
            <ul className="mt-2.5 flex flex-wrap gap-2">
              {passport.skills.map((skill) => (
                <li
                  key={skill}
                  className="rounded-full border border-[var(--color-accent-line)] bg-[var(--color-accent-soft)] px-3 py-1 text-xs font-medium text-[var(--color-ink)]"
                >
                  {skill}
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-medium text-[var(--color-muted)]">Project categories</h3>
            <ul className="mt-2.5 flex flex-wrap gap-2">
              {passport.categories.map((category) => (
                <li
                  key={category}
                  className="rounded-full border border-[var(--color-hairline)] bg-[var(--color-canvas)] px-3 py-1 text-xs font-medium text-[var(--color-ink)]"
                >
                  {category}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Approved Unexpired Competence Credentials */}
      <section
        aria-labelledby="passport-credentials-heading"
        className="rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-b border-[var(--color-hairline)] pb-4">
          <div className="flex items-center gap-2">
            <FileCheck2
              className="h-4 w-4 text-[var(--color-accent)]"
              aria-hidden="true"
            />
            <h2 id="passport-credentials-heading" className="text-base font-medium text-[var(--color-ink)]">
              Approved competence credentials
            </h2>
          </div>
          <span className="text-xs text-[var(--color-muted)]">
            +{CERT_POINTS} pts each · capped at {MAX_SCORED_CERTS} distinct credentials ({MAX_CERT_POINTS} pts max)
          </span>
        </div>

        {passport.approvedCertificates.length === 0 ? (
          <p className="mt-4 text-sm text-[var(--color-muted)]">
            No approved unexpired competence credentials are published on this Passport yet.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-[var(--color-hairline)]">
            {passport.approvedCertificates.map((cert) => (
              <li
                key={cert.id}
                className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 py-4 first:pt-2 last:pb-0"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-start gap-2">
                    <CheckCircle2
                      className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-ok)]"
                      aria-hidden="true"
                    />
                    <p className="min-w-0 text-sm font-medium break-words text-[var(--color-ink)]">
                      {cert.title}
                    </p>
                  </div>
                  <p className="text-xs text-[var(--color-muted)]">
                    Issued by <span className="text-[var(--color-ink)]">{cert.issuer}</span>
                  </p>
                  {cert.skills.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {cert.skills.map((skill) => (
                        <span
                          key={`${cert.id}-${skill}`}
                          className="rounded-full bg-[var(--color-canvas)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--color-slate)]"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </div>

                <div className="shrink-0 text-xs text-[var(--color-muted)] tabular-nums sm:text-right">
                  <p>Issued {cert.issueDate}</p>
                  <p className="mt-0.5">
                    {cert.expiryDate ? `Valid until ${cert.expiryDate}` : "No expiry"}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
