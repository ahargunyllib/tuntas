<!--VITE PLUS START-->

# Using Vite+, the Unified Toolchain for the Web

This project is using Vite+, a unified toolchain built on top of Vite, Rolldown, Vitest, tsdown, Oxlint, Oxfmt, and Vite Task. Vite+ wraps runtime management, package management, and frontend tooling in a single global CLI called `vp`. Vite+ is distinct from Vite, and it invokes Vite through `vp dev` and `vp build`. Run `vp help` to print a list of commands and `vp <command> --help` for information about a specific command.

Docs are local at `node_modules/vite-plus/docs` or online at https://viteplus.dev/guide/.

## Built-in Commands vs Scripts

`vp <name>` runs a built-in command. `vp run <name>` runs a `package.json` script or a `vite.config.ts` task. Scripts cannot overwrite built-ins, so `vp dev` and `vp run dev` may do different things. Check `package.json` and `vite.config.ts` first, and run `vp run <name>` when the project defines a script or task with that name.

## Running Scripts

Run TypeScript and JavaScript files with `vpx <file>`, for example `vpx ./scripts/seed.ts --dry-run`. It handles enums, decorators, JSX, and tsconfig `paths`, so do not add `tsx` or `ts-node` to run scripts. `vpx --watch <file>` reruns the file when a file it uses changes, in place of `tsx watch`. `vp node <file>` runs plain Node.js.

## Tool Versions

Run `vp toolchain` to show versions and relationships in the active Vite+ release. Add a tool name to select part of the graph. For example, run `vp toolchain vite`. Use `--global` to ignore the local `vite-plus` package. Use `vp why <package>` to show the package-manager dependency graph.

## Review Checklist

- [ ] Run `vp install` after pulling remote changes and before getting started.
- [ ] Run `vp check` and `vp test` to format, lint, type check and test changes.
- [ ] Check if there are `vite.config.ts` tasks or `package.json` scripts necessary for validation, run via `vp run <script>`.
- [ ] If setup, runtime, or package-manager behavior looks wrong, run `vp env doctor` and include its output when asking for help.

<!--VITE PLUS END-->

## Releases

Branch from `main` and merge back to `main`. A pull request carries a `type(scope): …` title, covers one concern, and has no AI-tool attribution. There are no changesets: versions stay at `0.1.0`. See `docs/engineering/releases.md`.

## Agent skills

### Issue tracker

Issues and specs live in GitHub Issues on `ahargunyllib/tuntas`. See `docs/agents/issue-tracker.md`.

### Triage labels

Triage uses the five default labels. See `docs/agents/triage-labels.md`.

### Domain docs

Single context: `GLOSSARY.md`, `docs/product.md`, and `docs/adr/`. ADRs keep the ADR-001 format. See `docs/agents/domain.md`.

## Code comments

Code carries no comments ([ADR-010](docs/adr/0010-no-code-comments.md)); the `tuntas/no-comments` lint rule enforces it. Put the reason in a name, an ADR, `GLOSSARY.md`, or an issue. See `docs/agents/comments.md`.

## Lint

Ultracite plus the vendored anti-slop rules ([ADR-014](docs/adr/0014-anti-slop-lint-rules.md)). Parse outside data with Zod instead of `typeof` checks, `unknown` parameters, or `Record<string, unknown>`. Don't edit `scripts/lint/anti-slop/` without updating its `UPSTREAM.md`.

## Testing

Tests live in each package's `tests/` folder. Database tests run against real PostgreSQL (`vp run db:up`), never a mock. See `docs/agents/testing.md`.

## Observability

The server logs one evlog wide event per unit of work ([ADR-011](docs/adr/0011-evlog-wide-events.md)). Add context with `context.log.set(...)`; never log message bodies, prompts, or AI output. See `docs/agents/observability.md`.

## Architecture

- Server: modules by domain under `apps/server/src/modules/<module>/`, with handler → service → repository. See `docs/agents/backend-architecture.md`.
- Console: tedx-2026 layout, `routes → features → shared`, with containers that fetch and components that render. See `docs/agents/frontend-architecture.md`.
