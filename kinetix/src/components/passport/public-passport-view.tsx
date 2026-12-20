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
      return "bg-[#F0F1F5] text-[#4B5165]";
  }
}

function badgeToneClass(tier: PublicPassportDto["badgeTier"]): string {
  switch (tier) {
    case "Platinum":
      return "bg-[var(--color-rail)] text-white";
    case "Gold":
    case "Silver":
    case "Bronze":
      return "bg-[var(--color-accent-soft)] text-[var(--color-accent)]";
    default:
      return "bg-[#F0F1F5] text-[#4B5165]";
  }
}

export function PublicPassportView({ passport }: PublicPassportViewProps) {
  return (
    <div className="space-y-5">
      {/* Identity & Verification Folio Card */}
      <section className="overflow-hidden rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)]">
        <div
          aria-hidden="true"
          className="h-1 w-full"
          style={{
            backgroundImage:
              "linear-gradient(90deg, #7FD8D0 0%, #C9B8F0 52%, #5B4FD6 100%)",
          }}
        />
        <div className="p-6 sm:p-7">
          <div className="flex flex-wrap items-start justify-between gap-5">
            <div className="flex items-start gap-4">
              {passport.avatarUrl ? (
                <Image
                  src={passport.avatarUrl}
                  alt={`${passport.displayName} portrait`}
                  width={72}
                  height={72}
                  unoptimized
                  className="h-[72px] w-[72px] shrink-0 rounded-full border border-[var(--color-hairline)] object-cover"
                />
              ) : (
                <div className="flex h-[72px] w-[72px] shrink-0 items-center justify-center rounded-full bg-[var(--color-accent-soft)] text-lg font-medium text-[var(--color-accent)]">
                  {initialsFromName(passport.displayName)}
                </div>
              )}

              <div className="min-w-0">
                <p className="text-xs font-medium tracking-[0.12em] text-[var(--color-accent)] uppercase">
                  Freelancer Reputation Passport
                </p>
                <h1 className="mt-1 text-2xl font-medium tracking-tight text-[var(--color-rail)] sm:text-[26px]">
                  {passport.displayName}
                </h1>
                <p className="mt-1 text-sm text-[var(--color-muted)] sm:text-[15px]">
                  {passport.headline}
                </p>

                <div className="mt-3.5 flex flex-wrap items-center gap-2">
                  {passport.identityVerified ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-accent-soft)] px-3 py-1 text-xs font-medium text-[var(--color-accent)]">
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      Identity verified
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F0F1F5] px-3 py-1 text-xs font-medium text-[#4B5165]">
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      Identity unverified
                    </span>
                  )}

                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${availabilityToneClass(passport.availability)}`}
                  >
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    {passport.availability}
                  </span>

                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${badgeToneClass(passport.badgeTier)}`}
                  >
                    <Award className="h-3.5 w-3.5" aria-hidden="true" />
                    Badge: {passport.badgeTier}
                  </span>
                </div>
              </div>
            </div>

            {passport.portfolioUrl ? (
              <a
                href={passport.portfolioUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D7D9E3] bg-white px-3.5 py-2 text-xs font-medium text-[var(--color-rail)] transition-colors hover:bg-[var(--color-canvas)]"
              >
                <Globe className="h-3.5 w-3.5 text-[var(--color-accent)]" aria-hidden="true" />
                <span>Portfolio</span>
                <ExternalLink className="h-3.5 w-3.5 text-[var(--color-muted)]" aria-hidden="true" />
              </a>
            ) : null}
          </div>
        </div>
      </section>

      {/* Competency, Badge & Reputation Strip (flat hairline dividers, zero nested cards) */}
      <section
        aria-label="Competency and reputation metrics"
        className="grid grid-cols-1 divide-y divide-[var(--color-hairline)] rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] md:grid-cols-3 md:divide-x md:divide-y-0"
      >
        <div className="p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium tracking-[0.08em] text-[var(--color-muted)] uppercase">
              Competency score
            </p>
            <Sparkles className="h-4 w-4 text-[var(--color-accent)]" aria-hidden="true" />
          </div>
          <p className="mt-2 text-3xl font-medium tracking-tight text-[var(--color-rail)]">
            {passport.competencyPoints}{" "}
            <span className="text-sm font-normal text-[var(--color-muted)]">pts</span>
          </p>
          <p className="mt-2 text-xs leading-relaxed text-[var(--color-muted)]">
            {passport.projectPoints} project pts ({passport.completedProjects} completed) ·{" "}
            {passport.certificatePoints} / {MAX_CERT_POINTS} certificate pts (
            {passport.scoredCertificateCount} / {MAX_SCORED_CERTS} scored)
          </p>
        </div>

        <div className="p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium tracking-[0.08em] text-[var(--color-muted)] uppercase">
              Badge tier
            </p>
            <Award className="h-4 w-4 text-[var(--color-accent)]" aria-hidden="true" />
          </div>
          <p className="mt-2 text-3xl font-medium tracking-tight text-[var(--color-rail)]">
            {passport.badgeTier}
          </p>
          <p className="mt-2 text-xs leading-relaxed text-[var(--color-muted)]">
            {passport.completedProjects === 0
              ? "Certificates alone never unlock a badge tier. Bronze requires 1+ completed project and 10+ points."
              : "Bronze 1/10 · Silver 3/45 · Gold 5/90 · Platinum 10/180 (projects/pts)."}
          </p>
        </div>

        <div className="p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium tracking-[0.08em] text-[var(--color-muted)] uppercase">
              Reputation
            </p>
            {passport.reputationIsDefault ? (
              <span className="rounded-full bg-[#F0F1F5] px-2 py-0.5 text-[11px] font-medium text-[#4B5165]">
                Default baseline
              </span>
            ) : (
              <span className="rounded-full bg-[var(--color-ok-surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--color-ok)]">
                Observed
              </span>
            )}
          </div>
          <p className="mt-2 text-3xl font-medium tracking-tight text-[var(--color-rail)]">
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
      <section className="rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] p-6">
        <h2 className="text-base font-medium text-[var(--color-rail)]">
          Profile overview &amp; expertise
        </h2>
        <p className="mt-2.5 text-sm leading-relaxed whitespace-pre-line text-[var(--color-ink)]">
          {passport.description}
        </p>

        <div className="mt-5 grid grid-cols-1 gap-5 border-t border-[var(--color-hairline)] pt-5 sm:grid-cols-2">
          <div>
            <p className="text-xs font-medium tracking-[0.08em] text-[var(--color-muted)] uppercase">
              Skills
            </p>
            <ul className="mt-2.5 flex flex-wrap gap-2">
              {passport.skills.map((skill) => (
                <li
                  key={skill}
                  className="rounded-full border border-[#D9D4FA] bg-[var(--color-accent-soft)] px-3 py-1 text-xs font-medium text-[var(--color-rail)]"
                >
                  {skill}
                </li>
              ))}
            </ul>
          </div>

          <div>
            <p className="text-xs font-medium tracking-[0.08em] text-[var(--color-muted)] uppercase">
              Project categories
            </p>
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
      <section className="rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-hairline)] pb-4">
          <div className="flex items-center gap-2">
            <FileCheck2
              className="h-4 w-4 text-[var(--color-accent)]"
              aria-hidden="true"
            />
            <h2 className="text-base font-medium text-[var(--color-rail)]">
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
                className="flex flex-wrap items-start justify-between gap-4 py-4 first:pt-2 last:pb-0"
              >
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <CheckCircle2
                      className="h-4 w-4 shrink-0 text-[var(--color-ok)]"
                      aria-hidden="true"
                    />
                    <p className="text-sm font-medium text-[var(--color-rail)]">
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
                          className="rounded-full bg-[var(--color-canvas)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--color-muted)]"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </div>

                <div className="shrink-0 text-right text-xs text-[var(--color-muted)]">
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
