import { execFileSync } from "node:child_process";
import path from "node:path";
import dotenv from "dotenv";

export default async function globalSetup() {
  dotenv.config({ path: path.resolve(process.cwd(), ".env") });

  const testDatabaseUrl = process.env.TEST_DATABASE_URL;
  if (!testDatabaseUrl) {
    throw new Error(
      "TEST_DATABASE_URL must be set in .env before running integration tests.",
    );
  }

  const parsed = new URL(testDatabaseUrl);
  const dbName = parsed.pathname.replace(/^\//, "");
  if (!/_test(?:_[a-zA-Z0-9-]+)?$/.test(dbName)) {
    throw new Error(
      `Refusing to run test migrations against non-test database "${dbName}".`,
    );
  }

  execFileSync("npx", ["prisma", "migrate", "deploy"], {
    cwd: process.cwd(),
    stdio: "inherit",
    env: {
      ...process.env,
      DATABASE_URL: testDatabaseUrl,
    },
  });
}
