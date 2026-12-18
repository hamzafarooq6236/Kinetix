import { expect, test, type Browser, type Page } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../../src/server/infra/crypto";

const PASSWORD = "a long browser passphrase";
const SHOTS = process.env.SHOTS_DIR;
const db = new PrismaClient({ datasourceUrl: process.env.TEST_DATABASE_URL });
const run = Date.now().toString(36);
const client = `areeba-${run}@example.test`, freelancer = `sana-${run}@example.test`, admin = `nida-${run}@example.test`;
const title = SHOTS ? "Campus Society Event Portal" : `Campus Society Event Portal ${run}`;

async function shot(page: Page, name: string) {
  if (!SHOTS) return;
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  await page.setViewportSize({ width: 1366, height: Math.max(900, height) });
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
  await page.setViewportSize({ width: 1366, height: 900 });
}
async function session(browser: Browser) {
  return (await browser.newContext()).newPage();
}
async function signIn(page: Page, email: string, password = PASSWORD) {
  await page.goto("/signin");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}
/** Registers through the interface and confirms with the link from the local outbox. */
async function join(page: Page, name: string, email: string, role: "Client" | "Freelancer") {
  await page.goto("/register");
  await page.getByLabel("Display name").fill(name);
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("radio", { name: role }).check();
  await shot(page, `register-${role.toLowerCase()}`);
  await page.getByRole("button", { name: "Create marketplace account" }).click();
  await expect(page.getByText("Check your email")).toBeVisible();
  await page.goto("/outbox");
  await page.getByRole("listitem").filter({ hasText: email }).getByRole("link", { name: "Open link" }).click();
  await page.getByRole("button", { name: "Confirm email" }).click();
  await expect(page.getByText("Email confirmed")).toBeVisible();
  await signIn(page, email);
  await expect(page).toHaveURL(/dashboard/);
}
async function requestIdentity(page: Page, reference: string) {
  await page.goto("/profile");
  await page.getByLabel("Synthetic reference").fill(reference);
  await page.getByText("This is a synthetic identity reference").click();
  await page.getByRole("button", { name: "Request approval" }).click();
  await expect(page.getByText("Pending", { exact: true }).first()).toBeVisible();
}
async function noSidewaysScroll(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
}

test.describe.configure({ mode: "serial" });
let clientPage: Page, freelancerPage: Page, adminPage: Page, projectUrl = "";

test.beforeAll(async ({ browser }) => {
  await db.account.create({ data: { email: admin, displayName: "Nida Ahmed", isAdmin: true, emailConfirmedAt: new Date(), passwordHash: await hashPassword(PASSWORD) } });
  for (const [name, skills, availability] of [["Haris Malik", ["React", "Next.js", "PostgreSQL", "Node.js"], "Available"], ["Maryam Noor", ["Next.js", "React", "TypeScript", "PostgreSQL"], "Limited"], ["Eman Saeed", ["Figma", "Poster design"], "Available"]] as const)
    await db.account.create({ data: { email: `${name.split(" ")[0].toLowerCase()}-${run}@example.test`, displayName: name, passwordHash: "unused", emailConfirmedAt: new Date(), identityStatus: "Approved", activeRole: "Freelancer",
      freelancerProfile: { create: { headline: "Demonstration profile", description: "Demonstration profile", skills: [...skills], categories: [name === "Eman Saeed" ? "Design" : "Software development"], availability, activatedAt: new Date() } } } });
  [clientPage, freelancerPage, adminPage] = await Promise.all([session(browser), session(browser), session(browser)]);
});
test.afterAll(() => db.$disconnect());

test("ATC-76 protected pages send a visitor to sign in", async ({ page }) => {
  for (const path of ["/dashboard", "/profile", "/admin/queue", "/admin/ai"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/signin/);
  }
  expect((await page.request.get("/evidence/unknown")).status()).toBe(404);
  await shot(page, "signin");
});

test("ATC-77 a Client and a Freelancer register, confirm and activate their roles", async () => {
  await join(clientPage, "Areeba Khan", client, "Client");
  await clientPage.goto("/profile");
  await clientPage.getByRole("button", { name: "Activate Client role" }).click();
  await expect(clientPage.getByText("Client profile saved.")).toBeVisible();

  await join(freelancerPage, "Sana Iqbal", freelancer, "Freelancer");
  await freelancerPage.goto("/profile");
  await freelancerPage.getByLabel("Headline").fill("Web developer for React and Next.js");
  await freelancerPage.getByLabel("Description").fill("I build responsive web products and show evidence for each criterion.");
  await freelancerPage.getByLabel("Skills").fill("React, Next.js, PostgreSQL");
  await freelancerPage.getByLabel("Software development").check();
  await freelancerPage.getByRole("button", { name: "Activate Freelancer role" }).click();
  await expect(freelancerPage.getByText("Freelancer profile saved.")).toBeVisible();
  await shot(freelancerPage, "profile-freelancer");
});

test("ATC-78 an Admin approves both identities with a reason", async () => {
  await requestIdentity(clientPage, "MOCK-CLIENT-014");
  await requestIdentity(freelancerPage, "MOCK-FREELANCER-008");
  await signIn(adminPage, admin);
  await expect(adminPage).toHaveURL(/admin\/queue/);
  await shot(adminPage, "admin-identity");
  for (const reference of ["MOCK-CLIENT-014", "MOCK-FREELANCER-008"]) {
    const item = adminPage.locator("[data-slot=card]").filter({ hasText: reference });
    await item.getByLabel(/reason/i).fill("Synthetic reference reviewed");
    await item.getByRole("button", { name: /approve/i }).click();
    await expect(adminPage.getByText(reference)).toHaveCount(0);
  }
  await clientPage.goto("/notifications");
  await expect(clientPage.getByText("Mock identity approved")).toBeVisible();
  await shot(clientPage, "notifications");
});

test("ATC-79 a Freelancer submits evidence and an Admin approves it", async () => {
  await freelancerPage.goto("/passport");
  await freelancerPage.getByLabel("Credential title").fill("React certificate");
  await freelancerPage.getByLabel("Issuer", { exact: false }).first().fill("Example Training Institute");
  await freelancerPage.getByLabel("Issue date").fill("2026-09-12");
  await freelancerPage.getByLabel("Relevant skills").fill("React");
  const upload = freelancerPage.getByLabel("Evidence file");
  await upload.setInputFiles({ name: "certificate.pdf", mimeType: "application/pdf", buffer: Buffer.from("not a pdf") });
  await freelancerPage.getByRole("button", { name: /submit for admin/i }).click();
  await expect(freelancerPage.getByText("Only PDF, PNG and JPEG files are accepted.")).toBeVisible();
  await expect(freelancerPage.getByLabel("Credential title")).toHaveValue("React certificate");
  await upload.setInputFiles({ name: "large.pdf", mimeType: "application/pdf", buffer: Buffer.alloc(15 * 1024 * 1024, "%PDF-") });
  await freelancerPage.getByRole("button", { name: /submit for admin/i }).click();
  await expect(freelancerPage.getByText("The file is larger than 10 MB.")).toBeVisible();
  await upload.setInputFiles({ name: "certificate.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 demonstration") });
  await freelancerPage.getByRole("button", { name: /submit for admin/i }).click();
  await expect(freelancerPage.getByText("Evidence submitted for administrator review.")).toBeVisible();
  await adminPage.goto("/admin/queue?tab=evidence");
  await shot(adminPage, "admin-evidence");
  await adminPage.getByLabel(/reason/i).first().fill("Readable and relevant");
  await adminPage.getByRole("button", { name: /^approve/i }).first().click();
  await expect.poll(() => db.competenceEvidence.count({ where: { account: { email: freelancer }, status: "Approved" } })).toBe(1);
  await freelancerPage.goto("/passport");
  await shot(freelancerPage, "passport");
});

test("ATC-80 a Client shapes a brief and generates a PRD", async () => {
  await clientPage.goto("/dashboard");
  await clientPage.getByRole("button", { name: "Create project" }).click();
  await expect(clientPage).toHaveURL(/projects\/[a-z0-9]+$/);
  projectUrl = new URL(clientPage.url()).pathname;
  const p = clientPage;
  await p.getByLabel("Project title").fill(title);
  await p.getByLabel(/category/i).first().selectOption("Software development");
  await p.getByLabel(/goals/i).fill("Help society coordinators publish events, manage student registrations and export attendance.");
  await p.getByLabel(/project budget/i).fill("30000");
  await p.getByLabel(/deadline/i).first().fill("2027-02-17");
  await p.getByLabel(/target users/i).fill("Society coordinators and students");
  await p.getByLabel(/^deliverables/i).fill("Responsive web portal\nSource package\nSetup and handover guide");
  await p.getByLabel(/required skills/i).fill("React, Next.js, PostgreSQL");
  await p.getByLabel(/^constraints/i).fill("English interface with keyboard access");
  await p.getByLabel(/out-of-scope/i).fill("Native mobile apps and live payments");
  await p.getByLabel(/success criteria/i).fill("A coordinator publishes an event and exports its attendance.");
  await p.getByLabel(/technical/i).fill("Next.js and PostgreSQL");
  const add = p.getByRole("button", { name: /add (a )?milestone/i });
  const titles = p.getByLabel(/^title/i);
  while ((await titles.count()) < 2) await add.click();
  const rows: [string, string, string, string][] = [["Interface review", "10000", "2027-01-10", "Every listed screen is shown in the review build"], ["Core portal", "20000", "2027-02-10", "A student can register once per event"]];
  for (const [i, [name, amount, date, criteria]] of rows.entries()) {
    await titles.nth(i).fill(name);
    await p.getByLabel(/^amount/i).nth(i).fill(amount);
    await p.getByLabel(/^due date/i).nth(i).fill(date);
    await p.getByLabel(/acceptance criteria/i).nth(i).fill(criteria);
  }
  await shot(p, "brief");
  await p.getByRole("button", { name: /generate/i }).click();
  await expect(p).toHaveURL(/\/prd/);
  await expect(p.getByText(/15 of 20/).first()).toBeVisible();
});

test("ATC-81 a suggestion completes the checklist and the PRD is published", async () => {
  const p = clientPage;
  await p.getByRole("button", { name: /^use/i }).first().click();
  await expect(p.getByText("In your brief")).toBeVisible();
  await p.getByRole("button", { name: "Create version 2" }).click();
  await expect(p.getByText(/16 of 20/).first()).toBeVisible();
  await shot(p, "prd-review");
  await p.getByRole("checkbox").last().check();
  await p.getByRole("button", { name: /approve/i }).click();
  await expect(p.getByText("Published", { exact: true }).first()).toBeVisible();
});

test("ATC-82 matching ranks the verified Freelancer and sends an invitation", async () => {
  const p = clientPage;
  await p.goto(`${projectUrl}/talent`);
  await p.getByRole("button", { name: "Run matching" }).first().click();
  await expect(p.getByText("Sana Iqbal").first()).toBeVisible();
  await expect(p.getByText("3 eligible candidates")).toBeVisible();
  await expect(p.getByText("Eman Saeed")).toHaveCount(0);
  await shot(p, "talent");
  await p.getByRole("button", { name: /shortlist/i }).first().click();
  await expect(p.getByText("Shortlisted", { exact: true }).first()).toBeVisible();
  await freelancerPage.goto("/opportunities");
  await freelancerPage.getByText(title).click();
  await expect(freelancerPage.getByText("No credit needed")).toBeVisible();
  await shot(freelancerPage, "opportunities");
  await freelancerPage.goto("/dashboard");
  await shot(freelancerPage, "dashboard-freelancer");
  await p.goto("/dashboard");
  await shot(p, "dashboard-client");
});

test("ATC-83 an Admin sees AI calls labelled as offline and must state an audit purpose", async () => {
  const p = adminPage;
  await p.goto("/admin/ai?tab=registry");
  await expect(p.getByText("AG-01").first()).toBeVisible();
  await shot(p, "ai-registry");
  await p.goto("/admin/ai?tab=calls");
  await expect(p.getByText(/offline/i).first()).toBeVisible();
  await shot(p, "ai-calls");
  await p.goto("/admin/ai?tab=audit");
  await expect(p.getByRole("cell", { name: "Project published" })).toHaveCount(0);
  await p.getByLabel(/purpose/i).first().fill("Demonstration review");
  await p.getByRole("button", { name: /view|open|show|read/i }).first().click();
  await expect(p.getByRole("cell", { name: "Audit read" }).first()).toBeVisible();
  await shot(p, "audit");
});

test("ATC-84 one account cannot open another account's project or the Admin pages", async () => {
  const response = await freelancerPage.goto(projectUrl);
  expect(response?.status()).toBe(404);
  await expect(freelancerPage.getByText(title)).toHaveCount(0);
  await freelancerPage.goto("/admin/queue");
  await expect(freelancerPage).toHaveURL(/dashboard/);
  expect((await freelancerPage.request.post("/audit-export", { form: { purpose: "x" }, headers: { origin: "http://localhost:3100" } })).status()).toBe(404);
});

test("ATC-85 main pages fit a phone without sideways scrolling", async () => {
  const visits: [Page, string, string][] = [[clientPage, projectUrl, "brief"], [clientPage, `${projectUrl}/prd`, "prd"], [clientPage, `${projectUrl}/talent`, "talent"], [freelancerPage, "/passport", "passport"], [freelancerPage, "/opportunities", "opportunities"], [adminPage, "/admin/queue", "admin"], [adminPage, "/admin/ai?tab=registry", "ai"]];
  for (const [page, path, name] of visits) {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(path);
    await noSidewaysScroll(page);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/mobile-${name}.png` });
    await page.setViewportSize({ width: 1366, height: 900 });
  }
});

test("ATC-86 signing out ends the session", async () => {
  await freelancerPage.goto("/dashboard");
  await freelancerPage.getByRole("button", { name: "Sign out" }).first().click();
  await expect(freelancerPage).toHaveURL(/signin/);
  await freelancerPage.goto("/passport");
  await expect(freelancerPage).toHaveURL(/signin/);
});

test("ATC-87 an account left idle for 31 minutes must sign in again", async () => {
  await db.session.updateMany({ where: { account: { email: client } }, data: { lastSeenAt: new Date(Date.now() - 31 * 60_000) } });
  await clientPage.goto("/dashboard");
  await expect(clientPage).toHaveURL(/signin/);
});
