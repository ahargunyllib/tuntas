# ADR-012: shadcn/ui on Base UI, Tailwind CSS, and TanStack Form for the console

- **Status:** Accepted
- **Date:** 2026-12-08

## Context

- The console is a React SPA for business admins (ADR-003). It needs:
  - forms for business configuration
  - dialogs, sheets, and menus for knowledge management
  - tables and charts for metrics
- `docs/brand` defines the look: semantic color tokens in a light and a dark theme, a type scale, radii, and Lucide icons.
- One person builds it, and the point of the project is the AI and the support flow, not a component library.
- The user's other projects (`tedx-2026`) use shadcn/ui on Base UI with TanStack Form and Zod.

## Decision

- **Components: shadcn/ui on Base UI**, style `base-nova`, Lucide icons.
  - The shadcn CLI copies them into `apps/console/src/shared/components/ui`, and we restyle them there.
  - They are app code, not a package: the console is their only consumer (ADR-003).
- **Styling: Tailwind CSS 4.**
  - `apps/console/src/index.css` copies the tokens from `docs/brand/tokens.json` as CSS variables, with a `.dark` class for the dark theme.
  - It defines the shadcn names on top of the brand tokens: `primary` is `brand`, `card` is `surface-raised`, `input` is `line-strong`, and so on.
  - It also exposes the brand names as utilities (`bg-attention-soft`, `text-title`). `text-sm` is set to the body size, because shadcn components use it for body text.
- **Theme:** light, dark, or system, chosen by the user and stored in `localStorage` under `tuntas-theme`.
  - `shared/lib/theme.tsx` owns the choice. An inline script in `index.html` reads the same key with the same rules and sets `.dark` before the first paint, so the page never flashes light.
  - If storage is blocked, `tryStoreTheme` fails quietly and the choice lasts until the page reloads.
- **Forms: TanStack Form with Zod schemas.**
  - One `use<Name>Form` hook per form in `features/<feature>/hooks`, holding the schema, the defaults, and the submit.
  - The schema validates on change, so a fixed field clears at once. A field shows its error only after the user leaves it or tries to save (`isFieldInvalid`).
- **Tables: TanStack Table v9**, through one `DataTable` component in `shared/components/data-table.tsx`. shadcn ships a data table guide, not a component, so this file is ours: lint covers it and the CLI never overwrites it.
- **Charts: Recharts**, through the shadcn chart component.

## Reasons

- **The components are copied in, so they are ours to restyle.** The brand needs its own radii, borders instead of shadows on cards, and status-colored badges. A component library would need overrides fighting its defaults.
- **Base UI over Radix:** shadcn uses Base UI by default for new projects since July 2026, Base UI is actively maintained, and `tedx-2026` already uses it.
- **Brand tokens stay the source of truth.** The shadcn names are aliases, so `shadcn add` keeps working without rewriting every class.
- **TanStack Form is type-safe from the default values to the submit**, and takes Zod 4 schemas directly through Standard Schema, with no adapter package. Zod is already in the stack for the oRPC contract (ADR-004), so form schemas and contract schemas share one library.
- **The same stack as `tedx-2026`**, so patterns carry over.

## Consequences

- **Updating a component is a manual merge.** A component added with the CLI also needs the edits in `src/shared/components/ui/README.md`: the `cn` import, the brand radius, and the input background.
- **Lint skips the copied code** (`vendoredShadcnFiles` in the root `vite.config.ts`: `shared/components/ui/**` and `shared/hooks/use-mobile.ts`). It doesn't follow the repo's lint rules, including `tuntas/no-comments` (ADR-010), and rewriting it would make every update harder. It is still formatted and type-checked. knip treats every file in `shared/components/ui` as an entry, so unused components stay whole.
- **`cn` is configured for the brand type scale** (`shared/lib/utils.ts`). shadcn's default `cn` mistakes `text-small` for a text color and drops the real color. `apps/console/tests/class-names.test.ts` guards it.
- **Brand tokens are copied by hand.** Change a color in `docs/brand/tokens.json` first, then in `index.css`. `TuntasLockup` is `docs/brand/logos/tuntas-lockup-mono.svg` as a component, so it takes the text color; a logo change updates both.
- **Each form field is written out in JSX** (`form.Field` plus `<Field>`). If many forms repeat the same fields, `createFormHook` with shared field components can remove the repetition later.
- **The console bundle grows** with Base UI, Recharts, and TanStack Table.
- **The brand has no chart palette yet.** Charts use green and neutrals, because status colors only mean a status.

## Alternatives considered

- **shadcn/ui on Radix:** equally capable, but no longer shadcn's default, and it differs from `tedx-2026`.
- **A component library** (Mantine, Chakra, MUI): faster to start, but its theme model fights the brand tokens, and the components aren't ours to change.
- **`packages/ui`:** keeps the design system apart from app code, but has one consumer, which ADR-003 doesn't allow yet.
- **React Hook Form:** the most used form library, with a mature Zod resolver, but its types are looser from the defaults to the submit, and it differs from `tedx-2026`.
- **Plain CSS with the brand variables:** no dependency, but every component, including accessible menus and dialogs, would be built by hand.

## Not decided here

The chart palette, an operator web inbox, and moving the kit to a package if a second consumer appears.
