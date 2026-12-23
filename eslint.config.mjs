import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Isolated QA builds/dev servers (NEXT_DIST_DIR=.next-*) are build output too.
    ".next-*/**",
    // Isolated QA tooling (CommonJS scripts with their own package.json); linted separately if ever needed.
    "qa-reports/**",
    "backend/**",
  ]),
]);

export default eslintConfig;
