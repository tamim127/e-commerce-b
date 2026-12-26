import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node", // component tests opt in with `// @vitest-environment jsdom`
    include: ["tests/**/*.test.{ts,tsx}", "src/**/*.test.{ts,tsx}"],
    exclude: ["node_modules/**", "backend/**", "e2e/**", "qa-reports/**"],
    coverage: { provider: "v8", include: ["src/**/*.{ts,tsx}"], reportsDirectory: "coverage" },
    setupFiles: ["tests/setup.ts"],
  },
});
