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
    ".next-creative-check/**",
    "aplus_kids_web/**",
    "aplus_kids_api/**",
    "scripts/**",
    "out/**",
    "build/**",
    "404/**",
    "_next/**",
    "_not-found/**",
    "audios/**",
    "fonts/**",
    "icons/**",
    "images/**",
    "info/**",
    "kids-zone/**",
    "market/**",
    "profile/**",
    "search/**",
    "videos/**",
    "watch/**",
    "404.html",
    "index.html",
    "index.txt",
    "__next.*",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
