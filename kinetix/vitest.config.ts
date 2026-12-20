import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve("src"),
      "server-only": path.resolve("tests/empty.ts"),
    },
  },
  test: {
    include: ["tests/{unit,integration}/**/*.test.ts"],
    fileParallelism: false,
    testTimeout: 20_000,
    setupFiles: ["tests/setup.ts"],
    globalSetup: ["tests/global-setup.ts"],
  },
});
