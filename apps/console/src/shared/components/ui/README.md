# shared/components/ui

[shadcn/ui](https://ui.shadcn.com) components on Base UI, restyled with the Tuntas brand tokens in `src/index.css`. Lint skips this folder, but format and type checks cover it ([ADR-012](../../../../../../docs/adr/0012-console-ui-kit.md)).

To add a component, run this from `apps/console`:

```bash
vp exec shadcn add <component>
```

Then:

1. Replace `from "cn"` with `from "@/shared/lib/utils"`. That `cn` knows the brand type styles (`text-small`, `text-title`, ...).
2. Apply the brand radius: `rounded-sm` for inputs and badges, `rounded-md` for buttons, cards, and menus, `rounded-lg` for dialogs. Use `ring-border` instead of `ring-foreground/10`.
3. Inputs use `bg-surface-raised` in both themes; drop shadcn's `dark:bg-input/30`.
4. Give a small interactive control a 44 px touch target: add `touch-target relative` to its root, as `Button` and `SelectTrigger` do. On a coarse pointer, `touch-target` (in `src/index.css`) grows an invisible `::after` to at least 44 × 44 px, so the control looks the same. If two controls sit closer than 44 px apart, their touch targets overlap; make them 44 px instead (`pointer-coarse:size-11`).
