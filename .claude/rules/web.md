---
paths:
  - "apps/web/**"
---

# apps/web rules

- Follow the team frontend conventions; load the `frontend` skill for any change here.
- Function components as `const Name = (props: NameProps) => ...`; no `React.FC`. Route files (`page.tsx`, `layout.tsx`) end with `export default Name`.
- Hooks start with `use`; handler props `on...`, implementations `handle...`; booleans `is/has/can/should`; constants `SCREAMING_SNAKE_CASE`.
- Import across folders with aliases (`@core/*`, `@shared/*`, `@config/*`, `@i18n/*`), never `../../`.
- Styling is Tailwind CSS v4 + shadcn/ui (a deliberate exception to the boilerplate's global SCSS). Use theme tokens (`bg-primary`, `text-muted-foreground`) rather than raw colors, merge classes with `cn()` from `@shared/utils/cn`, and add shadcn components only via `pnpm --filter @travel/web ui:add <name>`. No SCSS, CSS Modules or CSS-in-JS.
- All user-facing text goes through next-intl; add each key to both `messages/vi` and `messages/en`.
- Data comes only from apps/api via a service class on `ApiService`; no domain rules, no direct VietMap API calls (search, place, route, matrix: the browser only loads the map with the tilemap key), no secrets in `NEXT_PUBLIC_*`.
- `'use client'` only on leaf components that need state, effects or browser APIs.
- Browser e2e (Playwright) lives in `test/e2e/*.spec.ts` and imports `test`/`expect` from `test/e2e/support/fixtures.ts`, which blocks every request outside localhost, fakes Google sign-in and answers the VietMap style URL with an empty style. Find elements by role, label or i18n text, so give every interactive element an accessible name. Prevents: e2e that calls Google or VietMap, or breaks on a CSS change.
