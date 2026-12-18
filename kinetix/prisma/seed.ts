import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../src/server/infra/crypto";
import { seedReference } from "./seed-data";

const db = new PrismaClient();
// headline, skills, categories, availability, minimum budget, approved credential
const FREELANCERS: [string, string, string[], string[], "Available" | "Limited" | "Unavailable", number | null, string | null][] = [
  ["Sana Iqbal", "Web developer for React and Next.js", ["React", "Next.js", "PostgreSQL"], ["Software development"], "Available", 10000, "React"],
  ["Haris Malik", "Full-stack developer", ["React", "Next.js", "PostgreSQL", "Node.js"], ["Software development"], "Available", null, null],
  ["Maryam Noor", "Frontend developer", ["Next.js", "React", "TypeScript", "PostgreSQL"], ["Software development"], "Limited", 20000, null],
  ["Bilal Rafiq", "API and database developer", ["ReactJS", "NextJS", "PostgreSQL", "API development"], ["Software development"], "Available", 15000, null],
  ["Eman Saeed", "Interface and poster designer", ["Figma", "Poster design", "Illustration"], ["Design"], "Available", 8000, "Figma"],
  ["Usman Tariq", "Data analyst", ["Python", "Data visualization", "Excel"], ["Data analysis"], "Available", null, null],
  ["Zara Ali", "Senior web developer", ["React", "Next.js", "PostgreSQL"], ["Software development"], "Available", 90000, null],
  ["Omar Sheikh", "Web developer", ["React", "Next.js", "PostgreSQL"], ["Software development"], "Unavailable", null, null],
];

async function main() {
  await seedReference(db);
  if (process.env.NODE_ENV === "production") return console.log("Reference data is ready. Demonstration accounts are not created in production.");
  const password = process.env.SEED_PASSWORD;
  if (!password) throw new Error("Set SEED_PASSWORD in .env before seeding demonstration accounts.");
  const passwordHash = await hashPassword(password), now = new Date();
  const base = { passwordHash, emailConfirmedAt: now };
  const email = (name: string) => `${name.split(" ")[0].toLowerCase()}@example.test`;
  await db.account.upsert({ where: { email: email("Nida Ahmed") }, update: {}, create: { ...base, email: email("Nida Ahmed"), displayName: "Nida Ahmed", isAdmin: true } });
  await db.account.upsert({ where: { email: email("Areeba Khan") }, update: {}, create: { ...base, email: email("Areeba Khan"), displayName: "Areeba Khan", identityStatus: "Approved", activeRole: "Client", clientProfile: { create: { activatedAt: now } } } });
  for (const [displayName, headline, skills, categories, availability, minBudget, credential] of FREELANCERS) {
    const key = email(displayName);
    if (await db.account.findUnique({ where: { email: key } })) continue;
    const a = await db.account.create({ data: {
      ...base, email: key, displayName, identityStatus: "Approved", activeRole: "Freelancer",
      freelancerProfile: { create: { headline, description: `${headline}. Delivers work that can be checked against agreed criteria.`, skills, categories, availability, minBudget, activatedAt: now } },
      ...(credential ? { evidence: { create: { title: `${credential} certificate`, issuer: "Example Training Institute", skills: [credential], issueDate: new Date("2026-09-12"), expiryDate: new Date("2027-09-12"), fileName: "demonstration.pdf", fileMime: "application/pdf", fileSize: 0, storageKey: `seed-${key}`, status: "Approved", reason: "Demonstration record" } } } : {}),
    } });
    await db.creditEvent.createMany({ data: [{ accountId: a.id, kind: "First role activation", amount: 10, eventKey: `activation:${a.id}` }, { accountId: a.id, kind: "Verified complete profile", amount: 2, eventKey: `verified:${a.id}` }] });
  }
  console.log("Reference data and demonstration accounts are ready.");
}
main().finally(() => db.$disconnect());
