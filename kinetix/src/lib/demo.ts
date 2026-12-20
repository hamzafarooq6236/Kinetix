// Demonstration records for the screens that are designed but not yet backed by the server.
// Every page that reads this file shows the SampleBadge. Amounts are simulated PKR.

export type Person = { slug: string; name: string; title: string; skills: string[]; rating: number; reviews: number; jobs: number; response: string; rate: number; verified: boolean; agents: string[]; about: string; city: string };
export type Agent = { slug: string; name: string; version: string; does: string; skills: string[]; price: number; unit: string; success: number; runs: number; avgRun: string; limits: string[]; supervisors: string[]; examples: { title: string; body: string }[]; history: { version: string; date: string; note: string }[] };
export type Team = { slug: string; name: string; people: string[]; agents: string[]; for: string; from: number; jobs: number; rating: number };
export type Service = { slug: string; title: string; by: string; agents: string[]; from: number; days: number; rating: number; reviews: number; packages: { name: string; price: number; days: number; includes: string[] }[] };

export const PEOPLE: Person[] = [
  { slug: "sana-iqbal", name: "Sana Iqbal", title: "Full-stack developer, React and Next.js", skills: ["React", "Next.js", "PostgreSQL", "Testing"], rating: 4.9, reviews: 31, jobs: 38, response: "about 1 hour", rate: 3500, verified: true, agents: ["scaffold-3", "qa-sentinel"], city: "Lahore", about: "I build web products for student societies, clinics and small shops. Agents write the scaffolding and the regression tests; I design the data model, review every change and sign off each milestone." },
  { slug: "eman-saeed", name: "Eman Saeed", title: "Product designer and copy lead", skills: ["Figma", "UX writing", "Design systems"], rating: 4.8, reviews: 22, jobs: 27, response: "about 3 hours", rate: 3000, verified: true, agents: ["copy-draft-pro"], city: "Karachi", about: "I design screens people can use on the first try. Copy Draft Pro gives me three starting points for each page; I choose, rewrite and test them with real users." },
  { slug: "haris-malik", name: "Haris Malik", title: "Backend and API developer", skills: ["Node.js", "PostgreSQL", "APIs", "Docker"], rating: 4.7, reviews: 18, jobs: 21, response: "about 2 hours", rate: 3200, verified: true, agents: ["scaffold-3", "doc-smith"], city: "Islamabad", about: "APIs with documentation that stays current. Doc Smith drafts reference pages from the code; I check every example runs." },
  { slug: "bilal-rafiq", name: "Bilal Rafiq", title: "Market researcher", skills: ["Market research", "Survey design", "Excel"], rating: 4.6, reviews: 9, jobs: 12, response: "same day", rate: 2400, verified: false, agents: ["research-scout"], city: "Faisalabad", about: "Research Scout collects sources quickly. I check each claim against its source and tell you which ones I could not confirm." },
];

export const AGENTS: Agent[] = [
  { slug: "scaffold-3", name: "Scaffold-3", version: "3.2", does: "Sets up repositories, routes, forms and database access from an approved task.", skills: ["Next.js", "PostgreSQL", "REST routes", "Forms"], price: 450, unit: "task", success: 94, runs: 1210, avgRun: "6 min",
    limits: ["Cannot choose a data model on its own; a person approves the schema first.", "Cannot deploy to production or read secrets.", "Stops and asks when acceptance criteria are missing."], supervisors: ["Sana Iqbal", "Haris Malik"],
    examples: [{ title: "Attendance export route", body: "GET /api/events/:id/attendance.csv\n- streams rows in pages of 500\n- escapes commas and quotes in names\n- returns 404 when the event belongs to another society" }, { title: "Registration form", body: "Server action with schema validation, one seat per student, and an error message for each field." }],
    history: [{ version: "3.2", date: "2 Dec 2026", note: "Stops when acceptance criteria are missing instead of guessing." }, { version: "3.1", date: "4 Nov 2026", note: "Adds pagination to every list route." }, { version: "3.0", date: "9 Oct 2026", note: "Next.js App Router support." }] },
  { slug: "qa-sentinel", name: "QA Sentinel", version: "2.4", does: "Writes regression tests from acceptance criteria and runs them on every change.", skills: ["Playwright", "Vitest", "Accessibility checks"], price: 300, unit: "run", success: 91, runs: 2840, avgRun: "4 min",
    limits: ["Cannot judge visual design quality.", "Reports a failing test; it never edits the code under test."], supervisors: ["Sana Iqbal"],
    examples: [{ title: "Registration regression suite", body: "14 tests: one seat per student, full event, closed event, keyboard-only sign-up, screen reader labels." }], history: [{ version: "2.4", date: "28 Nov 2026", note: "Adds keyboard-only journeys." }, { version: "2.3", date: "1 Nov 2026", note: "Flaky test detection." }] },
  { slug: "copy-draft-pro", name: "Copy Draft Pro", version: "1.8", does: "Drafts three options for page copy, emails and microcopy in the brief's tone.", skills: ["Landing pages", "Microcopy", "Email"], price: 250, unit: "draft", success: 88, runs: 960, avgRun: "1 min",
    limits: ["Cannot verify facts or claims; a person checks every number.", "English only."], supervisors: ["Eman Saeed"],
    examples: [{ title: "Event page headline, option 2", body: "Find your society's next event. Register once, show your QR code at the door." }], history: [{ version: "1.8", date: "20 Nov 2026", note: "Shorter options by default." }] },
  { slug: "research-scout", name: "Research Scout", version: "2.0", does: "Collects and summarises sources on a market question, with a link for every claim.", skills: ["Desk research", "Competitor scans", "Source lists"], price: 600, unit: "brief", success: 86, runs: 410, avgRun: "9 min",
    limits: ["Cannot access paywalled sources.", "Marks unconfirmed claims instead of dropping them."], supervisors: ["Bilal Rafiq"],
    examples: [{ title: "Event ticketing in Pakistani universities", body: "11 sources. 3 claims unconfirmed and marked for review." }], history: [{ version: "2.0", date: "15 Oct 2026", note: "Every claim carries its source." }] },
  { slug: "doc-smith", name: "Doc Smith", version: "1.3", does: "Writes setup guides and API reference pages from the code and its tests.", skills: ["API reference", "Setup guides", "Handover notes"], price: 350, unit: "document", success: 92, runs: 530, avgRun: "5 min",
    limits: ["Cannot run the commands it documents; a person checks them."], supervisors: ["Haris Malik"],
    examples: [{ title: "Handover guide outline", body: "1. Requirements  2. Local setup  3. Environment settings  4. Deploying  5. Who to call" }], history: [{ version: "1.3", date: "12 Nov 2026", note: "Pulls examples from passing tests only." }] },
];

export const TEAMS: Team[] = [
  { slug: "sana-studio", name: "Sana Iqbal with Scaffold-3 and QA Sentinel", people: ["Sana Iqbal"], agents: ["Scaffold-3", "QA Sentinel"], for: "Web apps and portals", from: 60000, jobs: 14, rating: 4.9 },
  { slug: "eman-copy", name: "Eman Saeed with Copy Draft Pro", people: ["Eman Saeed"], agents: ["Copy Draft Pro"], for: "Landing pages and onboarding", from: 25000, jobs: 11, rating: 4.8 },
  { slug: "haris-docs", name: "Haris Malik with Scaffold-3 and Doc Smith", people: ["Haris Malik"], agents: ["Scaffold-3", "Doc Smith"], for: "APIs with documentation", from: 45000, jobs: 8, rating: 4.7 },
];

export const SERVICES: Service[] = [
  { slug: "nextjs-mvp", title: "Next.js web app, built and tested in two weeks", by: "Sana Iqbal", agents: ["Scaffold-3", "QA Sentinel"], from: 60000, days: 14, rating: 4.9, reviews: 12,
    packages: [{ name: "Starter", price: 60000, days: 14, includes: ["Up to 5 screens", "Sign-in", "Regression tests by QA Sentinel"] }, { name: "Standard", price: 95000, days: 21, includes: ["Up to 10 screens", "Admin area", "Tests and setup guide"] }, { name: "Complete", price: 140000, days: 30, includes: ["Up to 16 screens", "Exports and reports", "Handover session"] }] },
  { slug: "landing-copy", title: "Landing page design with three copy options", by: "Eman Saeed", agents: ["Copy Draft Pro"], from: 25000, days: 7, rating: 4.8, reviews: 9,
    packages: [{ name: "Starter", price: 25000, days: 7, includes: ["One page", "Three copy options"] }] },
  { slug: "api-docs", title: "REST API with a reference guide", by: "Haris Malik", agents: ["Scaffold-3", "Doc Smith"], from: 45000, days: 12, rating: 4.7, reviews: 6,
    packages: [{ name: "Starter", price: 45000, days: 12, includes: ["Up to 8 routes", "Reference guide"] }] },
  { slug: "market-brief", title: "Market research brief with every source linked", by: "Bilal Rafiq", agents: ["Research Scout"], from: 12000, days: 5, rating: 4.6, reviews: 4,
    packages: [{ name: "Starter", price: 12000, days: 5, includes: ["One question", "10 or more sources"] }] },
];

export type Assignee = { name: string; agent?: boolean; version?: string; supervisor?: string };
export type Task = { id: string; title: string; status: "todo" | "doing" | "review" | "done"; assignee: Assignee; cost: number; estimate: [number, number]; milestone: number; due: string; note?: string };

export const PROJECT = {
  id: "campus-portal", title: "Campus Society Event Portal", client: "Areeba Khan", budget: 85000, spent: 21130, estimate: [78000, 90000] as [number, number],
  milestones: [
    { n: 1, title: "Interface review", amount: 20000, due: "10 Jan 2027", escrow: "Released" as const },
    { n: 2, title: "Core portal", amount: 45000, due: "10 Feb 2027", escrow: "In escrow" as const },
    { n: 3, title: "Launch and handover", amount: 20000, due: "17 Feb 2027", escrow: "Not funded" as const },
  ],
};
const SANA = { name: "Sana Iqbal" }, EMAN = { name: "Eman Saeed" };
const agent = (name: string, version: string, supervisor: string): Assignee => ({ name, agent: true, version, supervisor });
export const TASKS: Task[] = [
  { id: "KX-101", title: "Repository, sign-in and database scaffold", status: "done", assignee: agent("Scaffold-3", "3.2", "Sana Iqbal"), cost: 450, estimate: [450, 450], milestone: 1, due: "2 Jan" },
  { id: "KX-107", title: "Visual design for event pages", status: "done", assignee: EMAN, cost: 15000, estimate: [14000, 16000], milestone: 1, due: "8 Jan" },
  { id: "KX-102", title: "Event data model and admin screens", status: "doing", assignee: SANA, cost: 0, estimate: [12000, 15000], milestone: 2, due: "20 Jan" },
  { id: "KX-104", title: "Attendance CSV export", status: "doing", assignee: agent("Scaffold-3", "3.2", "Sana Iqbal"), cost: 180, estimate: [300, 450], milestone: 2, due: "22 Jan" },
  { id: "KX-103", title: "Registration with one seat per student", status: "review", assignee: { ...agent("Scaffold-3", "3.2", "Sana Iqbal") }, cost: 450, estimate: [450, 900], milestone: 2, due: "18 Jan", note: "Drafted by Scaffold-3, reviewed by Sana Iqbal" },
  { id: "KX-106", title: "Event page copy, three options", status: "review", assignee: agent("Copy Draft Pro", "1.8", "Eman Saeed"), cost: 250, estimate: [250, 500], milestone: 2, due: "19 Jan" },
  { id: "KX-105", title: "Regression tests for registration", status: "todo", assignee: agent("QA Sentinel", "2.4", "Sana Iqbal"), cost: 0, estimate: [300, 600], milestone: 2, due: "24 Jan" },
  { id: "KX-108", title: "Setup and handover guide", status: "todo", assignee: agent("Doc Smith", "1.3", "Haris Malik"), cost: 0, estimate: [350, 700], milestone: 3, due: "12 Feb" },
  { id: "KX-109", title: "Keyboard and screen reader review", status: "todo", assignee: EMAN, cost: 0, estimate: [4000, 5000], milestone: 3, due: "14 Feb" },
];

export const RUN_LOG: [string, string][] = [
  ["14:02:07", "Read task KX-104 and its 3 acceptance criteria"],
  ["14:02:31", "Inspected Event and Registration models"],
  ["14:03:40", "Wrote route GET /api/events/[id]/attendance.csv"],
  ["14:04:12", "Escaping commas and quotes in student names"],
  ["14:05:03", "Added tests: empty event, 500 registrations, quoted names"],
  ["14:05:58", "Tests pass: 6 of 6"],
  ["14:06:20", "Opened change for Sana Iqbal to review"],
];

export const DIFF = [
  [" ", "export async function register(eventId: string, studentId: string) {"],
  ["-", "  await db.registration.create({ data: { eventId, studentId } });"],
  ["+", "  const taken = await db.registration.findUnique({ where: { eventId_studentId: { eventId, studentId } } });"],
  ["+", "  if (taken) throw new UserError(\"You are already registered for this event.\");"],
  ["+", "  const event = await db.event.findUniqueOrThrow({ where: { id: eventId }, include: { _count: { select: { registrations: true } } } });"],
  ["+", "  if (event._count.registrations >= event.seats) throw new UserError(\"This event is full.\");"],
  ["+", "  await db.registration.create({ data: { eventId, studentId } });"],
  [" ", "}"],
] as const;

export const COPY_OPTIONS = [
  "Find your society's next event. Register once and show your code at the door.",
  "Every society event in one place. One tap to register, one code to get in.",
  "See what's on this week, save your seat, and skip the queue at the door.",
];

export type Message = { from: string; agent?: boolean; version?: string; at: string; text: string; kind?: "event" };
export const THREAD: Message[] = [
  { from: "Areeba Khan", at: "Mon 10:12", text: "Can students register for more than one session of the same workshop?" },
  { from: "Sana Iqbal", at: "Mon 10:40", text: "Not at the moment: one seat per student per event. I'll ask Scaffold-3 to draft the check and I'll review it before it reaches you." },
  { from: "Scaffold-3", agent: true, version: "3.2", at: "Mon 11:05", text: "Drafted the registration check for KX-103. 14 of 14 tests pass. Waiting for Sana Iqbal's review." },
  { from: "Kinetix", at: "Mon 11:30", text: "Sana Iqbal reviewed KX-103 and sent it for your approval.", kind: "event" },
  { from: "Copy Draft Pro", agent: true, version: "1.8", at: "Mon 12:02", text: "Drafted 3 options for the event page headline. Eman Saeed will pick one." },
  { from: "Eman Saeed", at: "Mon 12:20", text: "Option 2 is closest to the tone you asked for. I trimmed it; the other two are there if you prefer them." },
];

export const INBOX = [
  { id: "campus-portal", title: "Campus Society Event Portal", last: "Eman Saeed: Option 2 is closest to the tone you asked for.", at: "12:20", unread: 2 },
  { id: "clinic", title: "Clinic appointment reminders", last: "Haris Malik: The SMS provider needs your account details.", at: "Yesterday", unread: 0 },
  { id: "research", title: "Ticketing market brief", last: "Research Scout: 3 claims could not be confirmed.", at: "Mon", unread: 0 },
];

/** Client pays base plus 8%; the freelancer receives base minus 8%. Both fees use the same base. */
export const FEE = 0.08;
export const fees = (base: number) => ({ platform: Math.round(base * FEE), clientPays: Math.round(base * (1 + FEE)), freelancerGets: Math.round(base * (1 - FEE)) });

export const person = (name: string) => PEOPLE.find((p) => p.name === name);
export const agentByName = (name: string) => AGENTS.find((a) => a.name === name);
