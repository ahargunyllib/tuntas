# Releases

How a change gets from a branch to `main`, and how to undo it.

## The flow

```text
main → short-lived branch → pull request → CI (Ready, Secret scan, PR title) → squash merge to main
  main → deploy (when an app has a deploy workflow)
```

- **Branch from `main`, merge back to `main`.** Keep branches short-lived: a few days at most. There are no release branches and no release pull requests.
- **`main` is what ships.** Every green push to `main` deploys. There is no deploy workflow yet. When an app gets one, add it as `deploy-<app>.yml`, list it below, and add its configuration and secrets to this file.
- **Versions are fixed at `0.1.0`.** There are no changesets, changelogs, or release tags for now.

| Workflow | Runs on | Does |
| --- | --- | --- |
| `ci.yml` | every pull request, every push to `main` | `vp run ready` (format, lint, unused code, types, tests), then `vp run build`. A secret scan with TruffleHog. |
| `pr-title.yml` | pull request opened, edited, or pushed | Checks the title format |
| `infra.yml` | pull requests and pushes to `main` that change `infra/` | Ansible syntax check and `ansible-lint` |

Dependabot opens weekly update pull requests for npm packages and GitHub Actions. The lint toolchain (`vite-plus`, `oxlint`, `oxlint-tsgolint`, `oxfmt`, `ultracite`) moves as one group. When `vite-plus` moves, set the `vite` alias in `pnpm-workspace.yaml` by hand to the `vite-plus-core` version that `vite-plus` pins.

## A pull request is done when it has

1. The code, and the tests it needs.
2. The docs it affects.
3. **A title** in the format below. The title becomes the commit message on `main`.

Run `vp run ready` before you push. CI runs the same checks.

## Pull request size

- **One concern per pull request.** Don't mix unrelated cleanup into a feature.
- **Split by layer when a feature mixes concerns**, such as schema, contract, server, and console. Each pull request must make sense on its own and leave `main` working.
- **About 500 hand-written changed lines, or 20 hand-written files, is a signal to split.** It is not a hard limit. Generated files (migrations, `routeTree.gen.ts`) don't count, but they ship with the change that produces them.
- **No AI-tool attribution** in commits or pull requests: no `Co-Authored-By` trailer for an assistant, no "Generated with" footer.

## Pull request titles

`type(scope)!: what is different afterwards, in plain words`

- Types: `feat`, `fix`, `perf`, `refactor`, `test`, `docs`, `build`, `ci`, `chore`, `revert`.
- Scope is optional: the app or area, such as `server`, `console`, or `contracts`.
- `!` means someone outside the pull request must act.
- Example: `feat(console): show open tickets on the home page`.

## Undo

- **Rollback:** revert the pull request on `main` (`revert: …`). The revert ships like any other change.
- **Hotfix:** fix it on `main` with a short-lived branch, like any other change.
