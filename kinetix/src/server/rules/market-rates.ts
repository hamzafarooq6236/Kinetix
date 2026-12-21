import { z } from "zod";
import { MAX_BUDGET_PAISA, PRD_CATEGORIES, isValidIsoDate } from "./scoping";

/**
 * PKR category market-rate reference data for CAP-02 budget realism (Ticket #15, FR-078).
 * Pure data + validation: no Prisma, no network, no `process.env`.
 *
 * Each record is one comparable delivered-project budget in integer paisa. Its `id` is the
 * stable reference the CAP-02 model must cite; code rejects any cited ID that is not here.
 * `DEFAULT_MARKET_RATES` is a minimal synthetic set so every category has a sample; the demo
 * seed (#20) can upsert a richer set through `upsertMarketRates()` with the same shape.
 */

export const MARKET_RATE_ID_PATTERN = /^MR-[A-Z0-9]{2,12}-\d{3,6}$/;
export const MARKET_RATE_TITLE_MAX_LENGTH = 140;
export const MARKET_RATE_SUMMARY_MAX_LENGTH = 400;

export interface MarketRateRecord {
  id: string;
  /** One of `PRD_CATEGORIES` (the onboarding categories). */
  category: string;
  title: string;
  scopeSummary: string;
  /** Delivered project budget, integer paisa (PKR × 100). */
  amountPaisa: number;
  /** Calendar date `YYYY-MM-DD` the rate was observed. */
  observedOn: string;
  source: string;
}

export const marketRateRecordSchema = z
  .object({
    id: z.string().regex(MARKET_RATE_ID_PATTERN),
    category: z.string().refine((value) => PRD_CATEGORIES.includes(value), {
      message: "Unknown project category.",
    }),
    title: z.string().trim().min(1).max(MARKET_RATE_TITLE_MAX_LENGTH),
    scopeSummary: z.string().trim().min(1).max(MARKET_RATE_SUMMARY_MAX_LENGTH),
    amountPaisa: z.number().int().min(1).max(MAX_BUDGET_PAISA),
    observedOn: z.string().refine(isValidIsoDate, { message: "Use a real YYYY-MM-DD date." }),
    source: z.string().trim().min(1).max(140),
  })
  .strict();

/** Validates a seed set: every record well formed, IDs unique. Throws on the first problem. */
export function parseMarketRateRecords(raw: readonly unknown[]): MarketRateRecord[] {
  const records = z.array(marketRateRecordSchema).parse(raw);
  const seen = new Set<string>();
  for (const record of records) {
    if (seen.has(record.id)) throw new Error(`Duplicate market-rate ID ${record.id}.`);
    seen.add(record.id);
  }
  return records;
}

const SOURCE = "Kinetix synthetic reference set v1";

function pkr(rupees: number): number {
  return rupees * 100;
}

function r(
  id: string,
  category: string,
  title: string,
  scopeSummary: string,
  rupees: number,
  observedOn: string,
): MarketRateRecord {
  return { id, category, title, scopeSummary, amountPaisa: pkr(rupees), observedOn, source: SOURCE };
}

/** Minimal synthetic defaults: five per category, medians matching the onboarding hints. */
export const DEFAULT_MARKET_RATES: readonly MarketRateRecord[] = Object.freeze([
  r("MR-WEB-001", "Web & Full-Stack", "Clinic booking website", "Next.js booking site with admin panel and SMS reminders.", 280_000, "2026-09-12"),
  r("MR-WEB-002", "Web & Full-Stack", "School fee portal", "Parent portal with fee vouchers, results and a staff dashboard.", 380_000, "2026-10-03"),
  r("MR-WEB-003", "Web & Full-Stack", "Logistics tracking dashboard", "Shipment tracking web app with role-based access and reports.", 450_000, "2026-10-21"),
  r("MR-WEB-004", "Web & Full-Stack", "Real-estate listings platform", "Listings, search filters, agent accounts and lead capture.", 560_000, "2026-11-08"),
  r("MR-WEB-005", "Web & Full-Stack", "Multi-tenant SaaS back office", "Multi-tenant billing, permissions and audit log for a SaaS.", 720_000, "2026-11-25"),
  r("MR-MOB-001", "Mobile Apps", "Restaurant ordering app", "Flutter ordering app with menu, cart and rider status.", 340_000, "2026-09-18"),
  r("MR-MOB-002", "Mobile Apps", "Field sales app", "Android app for order taking with offline catalogue sync.", 430_000, "2026-10-09"),
  r("MR-MOB-003", "Mobile Apps", "Telehealth consult app", "Cross-platform video consults, prescriptions and payments.", 520_000, "2026-10-27"),
  r("MR-MOB-004", "Mobile Apps", "Ride-hailing driver app", "Driver app with live location, trip flow and earnings.", 640_000, "2026-11-12"),
  r("MR-MOB-005", "Mobile Apps", "Banking companion app", "Secure account overview, transfers and biometric login.", 820_000, "2026-11-29"),
  r("MR-AID-001", "AI & Data", "Sales forecasting notebook", "Demand forecast model with a weekly report pipeline.", 360_000, "2026-09-20"),
  r("MR-AID-002", "AI & Data", "Urdu support chatbot", "LLM chatbot grounded on a help centre with handover.", 470_000, "2026-10-11"),
  r("MR-AID-003", "AI & Data", "Document extraction service", "OCR and field extraction for invoices with review UI.", 580_000, "2026-10-30"),
  r("MR-AID-004", "AI & Data", "Recommendation engine", "Product recommendations with offline evaluation and API.", 700_000, "2026-11-14"),
  r("MR-AID-005", "AI & Data", "Data warehouse and BI", "ELT pipelines, warehouse model and executive dashboards.", 900_000, "2026-12-01"),
  r("MR-DES-001", "Design & Product", "Brand refresh", "Logo refinement, palette and a short brand guide.", 180_000, "2026-09-05"),
  r("MR-DES-002", "Design & Product", "Marketing site design", "Figma designs for a 6-page marketing site.", 250_000, "2026-10-01"),
  r("MR-DES-003", "Design & Product", "Mobile app UX", "User flows, wireframes and hi-fi screens for an app.", 320_000, "2026-10-19"),
  r("MR-DES-004", "Design & Product", "Design system", "Component library and tokens in Figma with documentation.", 410_000, "2026-11-06"),
  r("MR-DES-005", "Design & Product", "Product discovery sprint", "Research, prototypes and usability tests over four weeks.", 520_000, "2026-11-22"),
  r("MR-ECM-001", "E-Commerce & POS", "Boutique online store", "Storefront with catalogue, cart and payment gateway.", 240_000, "2026-09-15"),
  r("MR-ECM-002", "E-Commerce & POS", "Single-branch POS", "Android POS with receipts and daily sales report.", 330_000, "2026-10-06"),
  r("MR-ECM-003", "E-Commerce & POS", "Grocery delivery store", "Web store with slots, rider assignment and inventory.", 410_000, "2026-10-24"),
  r("MR-ECM-004", "E-Commerce & POS", "Multi-branch pharmacy POS", "Offline-first POS across branches with stock transfers.", 520_000, "2026-11-10"),
  r("MR-ECM-005", "E-Commerce & POS", "Marketplace with vendor payouts", "Multi-vendor marketplace with commissions and payouts.", 680_000, "2026-11-27"),
  r("MR-FIN-001", "FinTech & Payments", "Payment link integration", "Payment links and webhooks for an existing store.", 380_000, "2026-09-22"),
  r("MR-FIN-002", "FinTech & Payments", "Wallet top-up service", "Wallet ledger with top-ups and reconciliation reports.", 520_000, "2026-10-13"),
  r("MR-FIN-003", "FinTech & Payments", "Micro-lending back office", "Loan origination, schedules and collections tracking.", 640_000, "2026-11-01"),
  r("MR-FIN-004", "FinTech & Payments", "Merchant settlement engine", "Daily settlement, fees and dispute workflow.", 780_000, "2026-11-16"),
  r("MR-FIN-005", "FinTech & Payments", "Remittance app", "Remittance app with KYC hand-off and FX quotes.", 980_000, "2026-12-03"),
  r("MR-OPS-001", "Cloud & DevOps", "CI pipeline setup", "CI/CD pipelines with tests and preview deployments.", 220_000, "2026-09-10"),
  r("MR-OPS-002", "Cloud & DevOps", "Cloud cost review", "Cost audit and rightsizing of an AWS account.", 300_000, "2026-10-04"),
  r("MR-OPS-003", "Cloud & DevOps", "Kubernetes migration", "Containerise three services and move to managed Kubernetes.", 390_000, "2026-10-22"),
  r("MR-OPS-004", "Cloud & DevOps", "Observability stack", "Metrics, logs, tracing and on-call alerting.", 480_000, "2026-11-09"),
  r("MR-OPS-005", "Cloud & DevOps", "Disaster recovery plan", "Multi-region backups, runbooks and a restore drill.", 600_000, "2026-11-26"),
  r("MR-QAS-001", "QA & Security", "Manual regression pass", "Test plan and manual regression of a web app.", 150_000, "2026-09-08"),
  r("MR-QAS-002", "QA & Security", "API test automation", "Automated API test suite wired into CI.", 220_000, "2026-09-29"),
  r("MR-QAS-003", "QA & Security", "Web penetration test", "OWASP-focused penetration test with a fix report.", 280_000, "2026-10-17"),
  r("MR-QAS-004", "QA & Security", "Mobile app security review", "Static and dynamic review of an Android app.", 360_000, "2026-11-04"),
  r("MR-QAS-005", "QA & Security", "End-to-end test suite", "Browser E2E suite for core journeys with reporting.", 450_000, "2026-11-21"),
]);
