import path from "node:path";
import dotenv from "dotenv";

dotenv.config({ path: path.resolve(process.cwd(), ".env"), quiet: true });

if (process.env.TEST_DATABASE_URL) {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
}

// Clear static REDIS_PREFIX from .env so each Vitest worker derives an isolated `kx-test-<poolId>` prefix.
if (process.env.VITEST_POOL_ID && process.env.VITEST_KEEP_REDIS_PREFIX !== "1") {
  delete process.env.REDIS_PREFIX;
}
