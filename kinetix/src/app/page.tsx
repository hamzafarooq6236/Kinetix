import type { Metadata } from "next";
import Link from "next/link";
import { BriefStarter } from "@/components/landing/brief-starter";
import {
  BADGE_TIERS,
  ENTRY_LINKS,
  MATCH_FORMULA,
  MATCH_INCLUSION_FLOOR,
  MATCH_WEIGHTS,
  PRD_GATE,
  PRIMARY_NAV,
  SAMPLE_CANDIDATES,
  SAMPLE_PRD,
  formatPkr,
  weightedTotal,
} from "@/components/landing/landing-content";
import styles from "@/components/landing/landing.module.css";
import { SilkRibbon } from "@/components/landing/silk-ribbon";

export const metadata: Metadata = {
  title: "Kinetix · Structured scope. Verified talent.",
  description:
    "Kinetix turns a rough brief into a gated 20-item PRD, then ranks verified freelancers with a published five-axis formula.",
};

function KinetixMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={styles.mark}>
      <path d="M3 3h5v8l8-8h6L12 13l10 8h-7l-7-6v6H3z" fill="currentColor" />
    </svg>
  );
}

function PrdPreview() {
  return (
    <figure className={styles.prdCard} aria-labelledby="prd-preview-caption">
      <div className={styles.prdCardTop}>
        <figcaption id="prd-preview-caption" className={styles.prdCaption}>
          Illustrative preview
        </figcaption>
        <span className={styles.chip}>{SAMPLE_PRD.version}</span>
      </div>
      <div className={styles.prdHeadline}>
        <p>
          {SAMPLE_PRD.itemsComplete}/{PRD_GATE.totalItems} Ready
        </p>
        <p>{formatPkr(SAMPLE_PRD.budgetPkr)}</p>
      </div>
      <ul className={styles.prdChecks}>
        {SAMPLE_PRD.checks.map((check) => (
          <li key={check.code}>
            <span className={styles.prdCode}>{check.code}</span>
            <span className={styles.prdLabel}>{check.label}</span>
            <span
              className={
                check.tone === "ok" ? styles.statusOk : styles.statusWarn
              }
            >
              <span aria-hidden="true" className={styles.statusDot} />
              {check.status}
            </span>
          </li>
        ))}
      </ul>
    </figure>
  );
}

export default function HomePage() {
  const milestoneTotal = SAMPLE_PRD.milestones.reduce(
    (sum, m) => sum + m.amountPkr,
    0,
  );

  return (
    <div className={styles.page}>
      <a href="#main" className={styles.skip}>
        Skip to content
      </a>

      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Link href="/" className={styles.brand} aria-label="Kinetix home">
            <KinetixMark />
            <span>Kinetix</span>
          </Link>
          <nav aria-label="Page sections" className={styles.nav}>
            <ul>
              {PRIMARY_NAV.map((item) => (
                <li key={item.href}>
                  <a href={item.href}>{item.label}</a>
                </li>
              ))}
            </ul>
          </nav>
          <div className={styles.headerActions}>
            <Link href={ENTRY_LINKS.signIn} className={styles.textLink}>
              Sign in
            </Link>
            <Link href={ENTRY_LINKS.register} className={styles.primarySmall}>
              Join Kinetix
            </Link>
          </div>
        </div>
      </header>

      <main id="main">
        <section
          className={styles.hero}
          aria-labelledby="hero-title"
          data-ribbon-scope
        >
          <div className={styles.heroInner}>
            <div className={styles.heroCopy}>
              <h1 id="hero-title" className={styles.display}>
                <span>Structured scope.</span>{" "}
                <span className={styles.displayAccent}>Verified talent.</span>
              </h1>
              <p className={styles.deck}>
                ScopeScribe enforces a mandatory {PRD_GATE.totalItems}-item PRD
                gate before talent matching begins.
              </p>
              <BriefStarter />
            </div>
            <div className={styles.heroStage}>
              <SilkRibbon />
              <PrdPreview />
            </div>
          </div>
        </section>

        <section
          id="matching"
          className={styles.band}
          aria-labelledby="matching-title"
        >
          <div className={styles.bandInner}>
            <div className={styles.matchGrid}>
              <div>
                <h2 id="matching-title" className={styles.heading}>
                  Transparent 5&#8209;Axis Talent Match
                </h2>
                <p className={styles.formula}>{MATCH_FORMULA}</p>
                <p className={styles.body}>
                  Every published project ranks eligible freelancers with the
                  same published weights. Totals below {MATCH_INCLUSION_FLOOR}{" "}
                  are left off the list; ties go to the stronger relevance
                  score.
                </p>
                <ol className={styles.weights}>
                  {MATCH_WEIGHTS.map((w) => (
                    <li key={w.axis}>
                      <div className={styles.weightRow}>
                        <span className={styles.weightLabel}>{w.label}</span>
                        <span className={styles.weightValue}>{w.percent}%</span>
                      </div>
                      <div className={styles.track} aria-hidden="true">
                        <span style={{ width: `${w.percent * 2}%` }} />
                      </div>
                      <p className={styles.weightNote}>{w.note}</p>
                    </li>
                  ))}
                </ol>
              </div>

              <div>
                <p className={styles.eyebrow}>Synthetic profiles · illustration only</p>
                <div className={styles.candidates}>
                  {SAMPLE_CANDIDATES.map((c) => {
                    const total = weightedTotal(c.scores);
                    return (
                      <article key={c.name} className={styles.candidate}>
                        <header className={styles.candidateHead}>
                          <h3>{c.name}</h3>
                          <span className={styles.matchBadge}>
                            {total}% match
                          </span>
                        </header>
                        <p className={styles.candidateRole}>{c.role}</p>
                        <ul className={styles.credentials}>
                          {c.credentials.map((cred) => (
                            <li key={cred}>
                              {cred === "Identity Verified" ? (
                                <svg viewBox="0 0 16 16" aria-hidden="true">
                                  <circle cx="8" cy="8" r="7" fill="currentColor" />
                                  <path
                                    d="m5 8.2 2 2 4-4.2"
                                    stroke="#fff"
                                    strokeWidth="1.6"
                                    fill="none"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                  />
                                </svg>
                              ) : null}
                              {cred}
                            </li>
                          ))}
                        </ul>
                        <table className={styles.breakdown}>
                          <caption className={styles.srOnly}>
                            {c.name} score by axis
                          </caption>
                          <thead>
                            <tr>
                              <th scope="col">Axis</th>
                              <th scope="col">Score</th>
                              <th scope="col">Points</th>
                            </tr>
                          </thead>
                          <tbody>
                            {MATCH_WEIGHTS.map((w) => (
                              <tr key={w.axis}>
                                <th scope="row">
                                  {w.label}{" "}
                                  <span className={styles.muted}>
                                    × {w.percent}%
                                  </span>
                                </th>
                                <td>{c.scores[w.axis]}</td>
                                <td>
                                  {((w.percent / 100) * c.scores[w.axis]).toFixed(1)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </article>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </section>

        <section
          id="scoping"
          className={styles.band}
          aria-labelledby="scoping-title"
        >
          <div className={styles.bandInner}>
            <div className={styles.scopeGrid}>
              <div>
                <h2 id="scoping-title" className={styles.heading}>
                  No vague brief reaches a freelancer.
                </h2>
                <ol className={styles.steps}>
                  <li>
                    <h3>Brief to draft</h3>
                    <p>
                      Paste a rough brief. The AG-01 interview asks clarifying
                      questions and proposes PRD sections you can adopt or
                      ignore.
                    </p>
                  </li>
                  <li>
                    <h3>The {PRD_GATE.totalItems}-item gate</h3>
                    <p>
                      All {PRD_GATE.coreItems} core items must be complete, and
                      at least {PRD_GATE.minimumComplete} of{" "}
                      {PRD_GATE.totalItems} overall. AI suggestions count only
                      after you adopt them.
                    </p>
                  </li>
                  <li>
                    <h3>Milestones in PKR</h3>
                    <p>
                      Milestone amounts must add up to the budget to the paisa,
                      and no milestone may fall after the deadline.
                    </p>
                  </li>
                  <li>
                    <h3>Screened before publishing</h3>
                    <p>
                      CAP-07 screens every version you publish. A risky or
                      uncertain result is held for an Admin, who must record a
                      reason.
                    </p>
                  </li>
                </ol>
              </div>

              <article
                id="sample-prd"
                className={styles.samplePrd}
                aria-labelledby="sample-prd-title"
                tabIndex={-1}
              >
                <p className={styles.eyebrow}>
                  Sample PRD · illustrative, not a real project
                </p>
                <div className={styles.sampleHead}>
                  <h3 id="sample-prd-title">{SAMPLE_PRD.title}</h3>
                  <span className={styles.chip}>{SAMPLE_PRD.version}</span>
                </div>
                <dl className={styles.facts}>
                  <div>
                    <dt>Readiness</dt>
                    <dd>
                      {SAMPLE_PRD.itemsComplete} of {PRD_GATE.totalItems} items
                    </dd>
                  </div>
                  <div>
                    <dt>Budget</dt>
                    <dd>{formatPkr(SAMPLE_PRD.budgetPkr)}</dd>
                  </div>
                  <div>
                    <dt>Timeline</dt>
                    <dd>{SAMPLE_PRD.weeks} weeks</dd>
                  </div>
                </dl>
                <div
                  className={styles.readiness}
                  role="img"
                  aria-label={`${SAMPLE_PRD.itemsComplete} of ${PRD_GATE.totalItems} checklist items complete`}
                >
                  {Array.from({ length: PRD_GATE.totalItems }, (_, i) => (
                    <span
                      key={i}
                      className={
                        i < SAMPLE_PRD.itemsComplete
                          ? styles.cellDone
                          : styles.cellOpen
                      }
                    />
                  ))}
                </div>
                <table className={styles.milestones}>
                  <caption className={styles.srOnly}>Milestones</caption>
                  <thead>
                    <tr>
                      <th scope="col">Milestone</th>
                      <th scope="col">Due</th>
                      <th scope="col">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {SAMPLE_PRD.milestones.map((m) => (
                      <tr key={m.name}>
                        <th scope="row">{m.name}</th>
                        <td>Week {m.week}</td>
                        <td>{formatPkr(m.amountPkr)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <th scope="row">Total</th>
                      <td />
                      <td>{formatPkr(milestoneTotal)}</td>
                    </tr>
                  </tfoot>
                </table>
                <ul className={styles.prdChecks}>
                  {SAMPLE_PRD.checks.map((check) => (
                    <li key={check.code}>
                      <span className={styles.prdCode}>{check.code}</span>
                      <span className={styles.prdLabel}>{check.label}</span>
                      <span
                        className={
                          check.tone === "ok"
                            ? styles.statusOk
                            : styles.statusWarn
                        }
                      >
                        <span aria-hidden="true" className={styles.statusDot} />
                        {check.status}
                      </span>
                    </li>
                  ))}
                </ul>
              </article>
            </div>
          </div>
        </section>

        <section
          id="passport"
          className={styles.band}
          aria-labelledby="passport-title"
        >
          <div className={styles.bandInner}>
            <div className={styles.passportGrid}>
              <div>
                <h2 id="passport-title" className={styles.heading}>
                  A Reputation Passport anyone can check.
                </h2>
                <p className={styles.body}>
                  Every freelancer gets a public Passport link that opens
                  without an account. It shows the verification seal, badge
                  tier, competency points, reputation, skills, availability and
                  approved certificates that have not expired.
                </p>
                <p className={styles.body}>
                  Email addresses, private files and pending or rejected items
                  never appear on it. Reputation starts at a neutral 50 until
                  delivered work is observed.
                </p>
              </div>
              <div>
                <table className={styles.tiers}>
                  <caption>Badge tiers</caption>
                  <thead>
                    <tr>
                      <th scope="col">Tier</th>
                      <th scope="col">Delivered projects</th>
                      <th scope="col">Points</th>
                    </tr>
                  </thead>
                  <tbody>
                    {BADGE_TIERS.map((b) => (
                      <tr key={b.tier}>
                        <th scope="row">{b.tier}</th>
                        <td>{b.projects}+</td>
                        <td>{b.points}+</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className={styles.footnote}>
                  10 points per delivered project, 5 per approved certificate
                  (up to 4). Certificates alone never unlock a tier.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className={styles.closing} aria-labelledby="closing-title">
          <div className={styles.bandInner}>
            <h2 id="closing-title" className={styles.heading}>
              Start with the brief. Earn the match.
            </h2>
            <p className={styles.body}>
              Create an account as a Client or a Freelancer. You can add the
              other role later.
            </p>
            <div className={styles.actions}>
              <Link href={ENTRY_LINKS.register} className={styles.primary}>
                Join Kinetix
              </Link>
              <Link href={ENTRY_LINKS.signIn} className={styles.secondary}>
                Sign in
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className={styles.footer}>
        <div className={styles.bandInner}>
          <p>
            Kinetix Increment 1: accounts and verification, ScopeScribe, talent
            matching and the AI service layer. Proposals, contracts and escrow
            arrive in Increment 2.
          </p>
          <p>Identity checks use synthetic MOCK references; no real identity documents are collected.</p>
        </div>
      </footer>
    </div>
  );
}
