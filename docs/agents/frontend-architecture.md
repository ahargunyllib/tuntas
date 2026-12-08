# Frontend architecture

These rules apply to `apps/console/src`. The layout follows tedx-2026's dashboard.

## Source layout

```text
apps/console/src/
├── main.tsx, index.css, routeTree.gen.ts   # bootstrap; routeTree.gen.ts is generated
├── routes/                                 # one file per URL (TanStack Router)
├── features/
│   └── <feature>/                          # one domain area, named by its glossary noun: tickets, knowledge
│       ├── components/   # presentational: props in, JSX out
│       ├── containers/   # fetch data and compose components
│       ├── hooks/        # custom hooks (use-*.ts)
│       ├── stores/       # client state shared across components (use-*-store.ts)
│       ├── types/        # types for this feature
│       └── utils/        # pure helpers: formatters, mappers
└── shared/
    ├── components/
    │   └── ui/           # shadcn/ui primitives, added with the shadcn CLI (ADR-012)
    ├── hooks/
    └── lib/              # orpc client, query client, mock-server/
```

- Create a folder only when the first file needs it.
- Dependency direction: `routes → features → shared`. `shared/` never imports from `features/` or `routes/`, and a feature doesn't import another feature's internals. Move code used by two features to `shared/`.
- Inside a feature, import with relative paths (`../components/tickets-table`). Across folders, import with `@/` (`@/features/tickets/containers/tickets-table-container`).
- File and folder names are kebab-case.
- Build UI from `@/shared/components/ui` and the brand utilities in `index.css` (`bg-surface-raised`, `text-title`). Add a missing primitive with the shadcn CLI, as `shared/components/ui/README.md` describes.

## Routes

- A route owns `createFileRoute`, `validateSearch` (a Zod schema for every search parameter it reads), `beforeLoad`, redirects, and the page layout.
- It composes containers and components. It doesn't fetch data itself.

## Containers and components

- A **container** (`<name>-container.tsx`, exporting `<Name>Container`) calls TanStack Query with the `orpc` utilities from `@/shared/lib/orpc`, handles loading and error states, and passes data to components.
- A **component** receives data through typed props and renders it. It never calls `useQuery`, `useMutation`, or `orpc`.
- Mutations live in a container or a hook, not in a component.
- **Stores** hold client state that several components share, such as a queue filter. Server data stays in the TanStack Query cache, never in a store. zustand comes in with the first store, as in tedx-2026.

## Mock server

Until the server answers the console's procedures, every console build, production included, serves the whole contract from an in-memory mock in `shared/lib/mock-server/`: `implement(contract)` with seeded data for the online store, behind the RPC link's `fetch`. Containers and components can't tell which one answers, and the header shows a "Mock data" badge.

- `VITE_MOCK_SERVER=false` at dev or build time calls the real server through `/rpc`. Turn the default off once the server implements `console.*`.
- A procedure added to the contract needs a mock handler too, or the console stops type-checking.
- Mock state lives in memory and resets when the page reloads.

## Audit

Run these after changing the console's structure:

```bash
# Components don't fetch.
rg -n 'useQuery|useMutation|orpc\.' apps/console/src -g '**/components/**'

# shared/ stays a dependency leaf.
rg -n '@/features/|@/routes/' apps/console/src/shared

# Routes validate the search parameters they read.
rg -n 'useSearch|validateSearch' apps/console/src -g '!routeTree.gen.ts'

vp run ready
```
