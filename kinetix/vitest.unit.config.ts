import path from "node:path";
import { defineConfig } from "vitest/config";

/** Fast zero-database unit test config for pure domain rules (src/server/rules/*). */
export default defineConfig({
  resolve: { alias: { "@": path.resolve("src"), "server-only": path.resolve("tests/empty.ts") } },
  test: { include: ["tests/unit/**/*.test.ts"] },
});
