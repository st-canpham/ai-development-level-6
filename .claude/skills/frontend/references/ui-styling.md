# UI Styling (Tailwind CSS v4 + shadcn/ui)

Use this reference when styling anything in `apps/web` or adding a UI component.

This replaces the boilerplate's global SCSS + BEM. The change is a deliberate, project-level exception so the team can build UI fast without designing a component system from scratch. Every other boilerplate convention still applies.

## Building blocks

| Need | Use |
| --- | --- |
| Button, alert, card, dialog, sheet, command, badge, toast… | shadcn/ui component in `src/shared/components/ui/` |
| Layout, spacing, typography, responsive | Tailwind utility classes |
| Conditional / merged classes | `cn()` from `@shared/utils/cn` |
| Variants of an app component | `cva()` from `class-variance-authority`, like `ui/button.tsx` |
| Icons | `lucide-react` (`aria-hidden` when decorative) |
| Colors, radius | Theme tokens from `src/app/globals.css` |

## Adding a shadcn component

```sh
pnpm --filter @travel/web ui:add card badge sheet
```

Always use this script, never `shadcn add` directly: it pins the CLI version, fixes the `cn` import the CLI gets wrong for our alias, and runs prettier so the files match the team style. Add a component only when a feature uses it.

Files in `ui/` are ours and may be edited, but prefer wrapping them: build app components (`PlaceCard`, `CheckinButton`) in `shared/components/` or `app/<route>/_components/` on top of `ui/` primitives.

## Theme tokens

Use semantic tokens, not raw colors:

```tsx
<p className="text-muted-foreground">…</p>     // yes
<p className="text-[#888888]">…</p>            // no
<div className="bg-primary text-primary-foreground">…</div>
```

Tokens live in `src/app/globals.css` (`:root` and `.dark`). `--primary` is the team brand blue `#2272c7`. To change the look, edit the token there, not individual components. Arbitrary values (`h-[70vh]`) are fine for one-off layout sizes that have no token.

## Class conventions

- Order classes is handled by `prettier-plugin-tailwindcss` (`pnpm format`); do not sort by hand.
- Mobile first: base classes for phones, then `sm:` `md:` `lg:`. The app must work at 375px wide.
- Merge external `className` props with `cn(base, className)` so callers can override.
- State styling via data/aria attributes when available (`aria-current="page"`, `data-[state=open]:`), otherwise `cn(..., isActive && '…')`.
- Long class lists stay inline; extract a `cva` only when there are real variants.

## Map styles

MapLibre brings its own styles (`maplibre-gl/dist/maplibre-gl.css`, imported by the map component). Size the map with Tailwind on the map's wrapper (`h-[70vh] w-full rounded-lg`); do not restyle or hide the map controls or the attribution with global CSS (the map vendor's attribution must stay visible).

## Do not

- Add SCSS files, CSS Modules, styled-components or inline `style={{}}` for static styles.
- Create a second button/input/dialog when a shadcn component exists.
- Hard-code hex/rgb colors when a token exists.
