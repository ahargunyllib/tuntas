# ADR-014: Anti-slop lint rules on top of Ultracite

- **Status:** Accepted
- **Date:** 2026-12-08

## Context

- Agents write most of the code (ADR-010). Types help them only if the code doesn't escape the types with `unknown`, `typeof` checks, or loose dictionaries.
- Tuntas wants Effect-style guarantees without Effect: parse at the boundary, typed contracts, real seams instead of mocks. Without a runtime that forces them, lint has to.
- Lint already runs Ultracite's `core` preset, type-aware, with `tuntas/no-comments`.
- [dmmulroy/anti-slop](https://github.com/dmmulroy/anti-slop) is an Oxlint plugin for exactly this. Its README recommends [`@cloudflare/oxlint-config`](https://github.com/cloudflare/oxlint-config) instead.

## Decision

- **Keep Ultracite `core` as the base.** It already turns on every type-aware rule the Cloudflare preset adds (`no-unsafe-*`, `no-unsafe-type-assertion`, `switch-exhaustiveness-check`, `no-floating-promises`, `consistent-type-imports`, …).
- **Vendor anti-slop** into `scripts/lint/anti-slop/` and turn on its generic rules as errors. Provenance and deviations are in `scripts/lint/anti-slop/UPSTREAM.md`.
- **One rule stays off:** `require-safety-comment-for-type-assertion` needs a comment, which ADR-010 bans. `typescript/no-unsafe-type-assertion` already rejects unsafe `as`.
- **`promise/prefer-await-to-then` is on** (off in Ultracite), so promises are consumed with `await` (ADR-015).
- **The vendored rules keep their tests** under `scripts/lint/anti-slop/tests/`, run by `vp test`.

## Reasons

- **The Cloudflare preset adds nothing here.** Its strict rules are already on through Ultracite. Switching would be churn.
- **anti-slop covers what Ultracite doesn't:** `typeof` narrowing instead of parsing, `unknown` parameters and returns, `Record<string, unknown>`, widening a value to `unknown` and asserting it back, and `vi.mock` instead of a dependency seam.
- **Vendored, not installed.** There is no npm package. The rules are ours to read and change, and they run on the Oxlint inside Vite+ with no extra dependency.

## Consequences

- External data is parsed with Zod where it enters, even small cases such as a table filter value or a form error list.
- `jsonb` columns are typed as `JsonObject`, not `Record<string, unknown>`. A domain payload gets its own type when its module lands.
- Tests replace dependencies through parameters, not module mocks (see [testing](../agents/testing.md)).
- `prefer-await-to-then` matches by method name, so Zod's `.catch()` fails it too. Use `safeParse` instead.
- `require-readable-spacing` adds blank lines around control flow. `vp check --fix` applies it.
- Updating anti-slop is a manual diff against upstream, following `UPSTREAM.md`.

## Alternatives considered

- **`@cloudflare/oxlint-config` instead of Ultracite:** the same strict rules under a different base. It doesn't include anti-slop's custom rules.
- **Ultracite alone:** misses the boundary rules above, which is the reason for this change.
- **The anti-slop Effect rules:** Tuntas doesn't use Effect.
