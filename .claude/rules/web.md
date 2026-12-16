---
paths:
  - "apps/web/**"
---

# apps/web rules

- Follow the team frontend conventions; load the `frontend` skill for any change here.
- Function components as `const Name = (props: NameProps) => ...`; no `React.FC`. Route files (`page.tsx`, `layout.tsx`) end with `export default Name`.
- Hooks start with `use`; handler props `on...`, implementations `handle...`; booleans `is/has/can/should`; constants `SCREAMING_SNAKE_CASE`.
- Import across folders with aliases (`@core/*`, `@shared/*`, `@config/*`, `@stylesheet/*`, `@i18n/*`), never `../../`.
- Styling is global SCSS with hyphenated BEM (`.plan-card-header-active`); register new partials in the folder's `_all.scss`.
- All user-facing text goes through next-intl; add each key to both `messages/vi` and `messages/en`.
- Data comes only from apps/api via a service class on `ApiService`; no domain rules, no direct Goong REST calls, no secrets in `NEXT_PUBLIC_*`.
- `'use client'` only on leaf components that need state, effects or browser APIs.
