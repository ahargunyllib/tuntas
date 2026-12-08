# Tuntas — brand basics

**Tuntas** (Indonesian: _done, seen through to the end_) is an AI customer support platform that resolves customer issues across the channels a business already uses, with human operators overseeing the AI. The name is the positioning: not just answers, resolutions.

**Tagline:** Support that sees it through.

The product UI is in English. The name stays Indonesian and is never translated in the UI.

## Personality

- **Calm.** Support work is stressful. The interface is quiet so that problems stand out.
- **Evidence first.** Every AI answer shows where it came from: sources, tool calls, and who approved what.
- **Finishes the job.** Status is always clear: what is open, who owns it, and what happens next.

What Tuntas is not: playful, flashy, or "magical AI". Avoid sparkles, glowing gradients, and robot imagery.

## Logo

The mark is a lowercase **t** whose stem curves into a **check**. It shows a conversation carried through to a resolution.

| File | Use |
| --- | --- |
| `tuntas-lockup.svg` | Default: mark + wordmark on light backgrounds |
| `tuntas-lockup-dark.svg` | On dark backgrounds |
| `tuntas-lockup-mono.svg` | One color, uses `currentColor` (inline SVG in code) |
| `tuntas-mark.svg` / `tuntas-mark-dark.svg` | Mark alone: favicon, avatar for the bot, small spaces |
| `tuntas-app-icon.svg` | App icon: white mark on a `brand` tile with `radius-lg` corners |

Rules:

- The wordmark is always lowercase: **tuntas**. In running text, write **Tuntas**.
- Keep clear space of at least one stroke width of the mark on every side of the lockup.
- Don't recolor the mark outside `brand`, `ink`, or `on-brand`. Don't add effects, outlines, or gradients.
- Minimum size: mark 16px, lockup 80px wide.

The wordmark is Plus Jakarta Sans Bold, converted to outlines.

## Color

Mostly neutral, with one green for identity and three status colors that only ever mean a status.

- **Neutrals carry the UI:** `surface`, `surface-raised`, `surface-sunken`, `line`, `ink`, `ink-muted`.
- **`brand` (Tuntas green)** is for the logo, primary actions, links, and Resolved. Use one primary button per view.
- **Status colors are reserved for ticket state.** Don't use them for decoration.

| Ticket state | Badge |
| --- | --- |
| Open | `attention` text on `attention-soft` |
| Needs approval (flag) | `attention` text on `attention-soft` |
| In progress | `active` text on `active-soft`, with the owner's name |
| Waiting on customer | `ink-muted` text on `surface-sunken` |
| Resolved | `brand` text on `brand-soft` |
| Closed | `ink-muted` text on `surface-sunken` |

Errors and failed tool calls use `danger` on `danger-soft`.

Amber (attention) and blue (active) differ in lightness as well as hue. Every badge also carries its text label, so status never relies on color alone.

Both themes are first-class. All text tokens reach at least 4.5:1 on the surfaces named in their usage notes.

## Typography

- **Plus Jakarta Sans** for everything in the UI. It was designed in Jakarta, which fits an Indonesian name. Hosted on Google Fonts.
- **JetBrains Mono** for things that are data: ticket IDs (`TCK-1042`), tool names (`get_order_status`), source references, and timestamps in logs.
- Sentence case everywhere: headings, buttons, menu items. No all caps.
- Use `display` only on marketing pages and empty states. The product starts at `title`.

## Layout and shape

- 4px base grid. Spacing tokens `space-1` to `space-8`.
- Medium rounding (`radius-md` for buttons and cards). Pills (`radius-full`) only for chips and avatars.
- Borders over shadows: cards are `surface-raised` with a `line` border. Use a shadow only for floating layers (menus, dialogs).
- Dense but breathable: operators scan queues all day, so lists use compact rows (`space-3` padding) with clear status badges on the left.

## Iconography

Use **Lucide** icons (ISC licensed), 1.75px stroke, round caps, which matches the logo's round strokes. Sizes 16px in dense UI, 20px elsewhere. Icons take the color of the text next to them.

## Voice (UI copy)

- Plain and specific. Say what happened and what comes next: "Refund needs approval. Rina asked for $24 back on order #1042."
- Name the actor: "AI escalated", "Dimas resolved", "Customer replied".
- Never blame the customer or the operator. "We couldn't find that order" instead of "Invalid order number".
- Buttons start with a verb: "Claim ticket", "Approve refund", "Release to queue".
- No exclamation marks or emoji in the product UI.

The AI's replies to customers follow **each business's** voice, configured per business, not the Tuntas voice. The Tuntas voice applies to Tuntas's own UI: the web app and operator messages.

## Using this system

Read `tokens.json` for every value. The console copies them into `apps/console/src/index.css` as CSS variables and Tailwind utilities (`bg-surface-raised`, `text-attention`, `text-title`), and maps the shadcn/ui names (`primary`, `muted`, ...) onto them; its components live in `apps/console/src/shared/components/ui`. Colors are semantic tokens with a light and a dark theme; the light theme is the default. Text on a brand fill is `on-brand`, never hard-coded white. Logos are in `logos/`.
