# anti-slop (vendored)

- **Source:** https://github.com/dmmulroy/anti-slop
- **Commit:** `63dbb09f73438e550a6991dc6d778f979ffbf183` (2026-11-20)
- **Copied:** `src/` without `effect/`, into `scripts/lint/anti-slop/`. Rule tests moved to `tests/`.
- **License:** MIT (`LICENSE`). The readable-spacing engine is vendored from ESLint Stylistic (`vendor/eslint-stylistic/`).

## Deviations from upstream

- Imports `vite-plus/lint/plugins` and `vite-plus/lint/plugins-dev` instead of `@oxlint/plugins` and `oxlint/plugins-dev`, so the rules run on the Oxlint that Vite+ ships and need no extra dependency.
- Tests register Vitest's `describe` and `it` on `RuleTester`, so `vp test` runs them.
- `require-readable-spacing-cli.test.ts` is left out: it shells out to an `oxlint` binary.
- The Effect rules are left out: Tuntas doesn't use Effect.
- `require-safety-comment-for-type-assertion` is registered but off: it requires a comment, and ADR-010 bans comments. `typescript/no-unsafe-type-assertion` already rejects unsafe assertions.

## Updating

Copy the new upstream `src/` over a scratch directory, diff it against this folder, and reapply the deviations above. Record the new commit here.
