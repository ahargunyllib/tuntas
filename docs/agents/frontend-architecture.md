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

## Tables on narrow screens

`DataTable` is a container (`@container/data-table`), so it responds to its own width, not the viewport's. With the sidebar open, a 900 px window leaves the table about 600 px.

- Below 40rem, a column with `meta: { priority: "low" }` hides. Keep visible the columns that identify a row and the ones the list is sorted by.
- Show a hidden column's value inside a visible cell with `hidden data-table-narrow:block`, like the Customer under the Ticket number in the queue.
- `narrowLayout="cards"` turns each row into a card below 48rem, for tables with long descriptions such as Tools. Mark the title column `meta: { cardRole: "title" }` and the actions column `meta: { cardRole: "action" }`. The other cells show their header as a label.

## Mock server

The console calls the server through `/rpc`. In development it can serve the whole contract from an in-memory mock in `shared/lib/mock-server/` instead: `implement(contract)` with seeded data for the online store, behind the RPC link's `fetch`. Containers and components can't tell which one answers.

- `VITE_MOCK_SERVER=true vp run dev` turns the mock on, and the header shows a "Mock data" badge. A production build ignores the switch and always calls the server.
- A procedure added to the contract needs a mock handler too, or the console stops type-checking.
- Mock state lives in memory and resets when the page reloads.
- The mock answers `signIn.status` with a signed-in "Mock admin", so the console opens without Google. Sign-out is off in mock mode.

## Sign-in

Business admins sign in with Google through Better Auth on the server ([ADR-019](../adr/0019-console-sign-in-with-better-auth.md)).

- Every console page sits under the pathless `routes/_console.tsx` layout. Its `beforeLoad` asks `signIn.status` and redirects to `/sign-in` unless the status is `signed_in`.
- `features/sign-in` owns the sign-in page, the Business admin menu in the sidebar, and sign-out. Sign-in and sign-out go through `authClient` in `shared/lib/auth-client.ts`; the session itself is read only through `signIn.status`.
- A console procedure that answers `UNAUTHORIZED`, for example after the session expired, sends the Business admin back to `/sign-in`.
- In development, Vite forwards `/api/auth` to the server like `/rpc`, so the Google redirect URI is `http://localhost:5173/api/auth/callback/google` (`infra/README.md`).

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
