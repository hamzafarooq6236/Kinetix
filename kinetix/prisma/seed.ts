import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { seedMarketRates } from "../src/server/infra/budget-realism-repository";

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is required to run prisma/seed.ts");
  }

  const adapter = new PrismaPg({ connectionString });
  const prisma = new PrismaClient({ adapter });

  try {
    await prisma.systemCheck.upsert({
      where: { key: "bootstrap" },
      update: { value: "ready" },
      create: { key: "bootstrap", value: "ready" },
    });
    await seedMarketRates(undefined, prisma);
  } finally {
    await prisma.$disconnect();
  }
}

void main();
