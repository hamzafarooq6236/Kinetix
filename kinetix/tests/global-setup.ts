import { execSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";
import { seedReference } from "../prisma/seed-data";

export default async function setup() {
  process.loadEnvFile(".env");
  const url = process.env.TEST_DATABASE_URL ?? "";
  if (!new URL(url).pathname.endsWith("_test")) throw new Error("TEST_DATABASE_URL must name a database that ends in _test.");
  const env = { ...process.env, DATABASE_URL: url };
  const db = new PrismaClient({ datasourceUrl: url });
  await db.$executeRawUnsafe("DROP SCHEMA public CASCADE");
  await db.$executeRawUnsafe("CREATE SCHEMA public");
  execSync("npx prisma migrate deploy", { env, stdio: "pipe" });
  await db.$disconnect();
  const fresh = new PrismaClient({ datasourceUrl: url });
  await seedReference(fresh);
  await fresh.$disconnect();
}
