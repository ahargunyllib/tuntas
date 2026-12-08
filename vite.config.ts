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

const ignorePatterns = [
  ...(core.ignorePatterns ?? []),
  ...(ultracite.ignorePatterns ?? []),
  ...generatedFiles,
];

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
    ],
    rules: {
      "vite-plus/prefer-vite-plus-imports": "error",
      "tuntas/no-comments": "error",
    },
    options: { typeAware: true, typeCheck: true },
    extends: [core, vitest],
    ignorePatterns: [...ignorePatterns, ...vendoredShadcnFiles],
  },
  run: {
    cache: true,
    tasks: {
      "db:up": {
        command: "docker compose up -d --wait postgres",
        cache: false,
      },
      "db:down": { command: "docker compose down", cache: false },
    },
  },
});
