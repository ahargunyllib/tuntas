import ultracite from "ultracite/oxfmt";
import core from "ultracite/oxlint/core";
import vitest from "ultracite/oxlint/vitest";
import { defineConfig } from "vite-plus";

const generatedFiles = [
  "apps/console/src/routeTree.gen.ts",
  "packages/db/migrations/**",
];

const vendoredShadcnFiles = [
  "apps/console/src/shared/components/ui/**",
  "apps/console/src/shared/hooks/use-mobile.ts",
];

const vendoredLintRules = ["scripts/lint/anti-slop/**"];

const ansibleVaultFiles = ["infra/vars/secrets.yml"];

const ignorePatterns = [
  ...(core.ignorePatterns ?? []),
  ...(ultracite.ignorePatterns ?? []),
  ...generatedFiles,
  ...vendoredLintRules,
  ...ansibleVaultFiles,
];

const antiSlopRules = {
  "anti-slop/no-array-filter-map": "error",
  "anti-slop/no-reduce-accumulator-copy": "error",
  "anti-slop/no-chained-type-assertions": "error",
  "anti-slop/no-conditional-empty-object-spread": "error",
  "anti-slop/no-known-value-widening": "error",
  "anti-slop/no-module-mocking": "error",
  "anti-slop/no-object-parameters": "error",
  "anti-slop/no-reflect-apply": "error",
  "anti-slop/no-reflect-get": "error",
  "anti-slop/no-runtime-typeof": "error",
  "anti-slop/no-shape-in-symbol-names": "error",
  "anti-slop/no-unknown-parameters": "error",
  "anti-slop/no-unknown-returns": "error",
  "anti-slop/no-unknown-type-aliases": "error",
  "anti-slop/no-unsafe-dictionary-type": "error",
  "anti-slop/no-widen-then-assert": "error",
  "anti-slop/require-readable-spacing": "error",
  "anti-slop/require-safety-comment-for-type-assertion": "off",
} as const;

const rulesThatMistakeTaggedErrorFactoriesForThrows = {
  "unicorn/throw-new-error": "off",
} as const;

export default defineConfig({
  staged: {
    "*": "vp check --fix",
  },
  fmt: {
    ...ultracite,
    ignorePatterns,
  },
  lint: {
    jsPlugins: [
      { name: "vite-plus", specifier: "vite-plus/oxlint-plugin" },
      "./scripts/lint/no-comments.ts",
      { name: "anti-slop", specifier: "./scripts/lint/anti-slop/index.ts" },
    ],
    rules: {
      "vite-plus/prefer-vite-plus-imports": "error",
      "tuntas/no-comments": "error",
      "promise/prefer-await-to-then": "error",
      ...antiSlopRules,
      ...rulesThatMistakeTaggedErrorFactoriesForThrows,
    },
    options: { typeAware: true, typeCheck: true },
    overrides: [
      {
        files: ["apps/server/src/modules/*/errors.ts"],
        rules: { "max-classes-per-file": "off" },
      },
      {
        files: ["apps/server/tests/**"],
        rules: { "unicorn/require-post-message-target-origin": "off" },
      },
    ],
    extends: [core, vitest],
    ignorePatterns: [...ignorePatterns, ...vendoredShadcnFiles],
  },
  resolve: { tsconfigPaths: true },
  test: {
    globalSetup: ["packages/db/tests/reset-database.ts"],
  },
  run: {
    cache: true,
    tasks: {
      ready: {
        command: "vp check && vp run knip && vp run -r typecheck && vp test",
        cache: { env: ["TEST_DATABASE_URL"] },
      },
      "db:up": {
        command: "docker compose up -d --wait postgres",
        cache: false,
      },
      "db:down": { command: "docker compose down", cache: false },
    },
  },
});
