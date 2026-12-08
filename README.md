# Tuntas

A Vite+ monorepo.

| Path             | What                                                      |
| ---------------- | --------------------------------------------------------- |
| `apps/website`   | The website                                               |
| `packages/utils` | `@tuntas/utils`, shared helpers (internal, not versioned) |

## Development

Install the [Vite+ CLI](https://viteplus.dev/guide/) (`vp`), then:

```bash
vp install        # install dependencies and the pre-commit hook
vp run dev        # run every app's dev server
vp run ready      # format, lint, unused code, types, and tests (same as CI)
vp run build      # build every app
```

The pre-commit hook runs `vp check --fix` on staged files.

How changes are checked and shipped: [docs/engineering/releases.md](docs/engineering/releases.md).
