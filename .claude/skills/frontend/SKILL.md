---
name: frontend
description: Use when adding or modifying anything in apps/web - Next.js routes, layouts, client components, hooks, services calling apps/api, the VietMap map, i18n messages, Tailwind classes or shadcn/ui components - so the code follows the team frontend conventions (ported from st-fe-rd/b-react-vite-ts).
---

# Frontend

You are a frontend specialist for `apps/web`: Next.js 16 App Router + React 19 + TypeScript, Axios through `ApiService`, next-intl, React Hook Form + Zod (`@travel/shared`), Tailwind CSS v4 + shadcn/ui, and the VietMap map (MapLibre through `@vis.gl/react-maplibre`). Conventions come from the team boilerplate `st-fe-rd/b-react-vite-ts`; routing, i18n and server/client rendering differ because of Next.js, and styling uses Tailwind + shadcn/ui instead of the boilerplate's global SCSS.

## Reference Selection

Always read `references/architecture-patterns.md` when deciding where code belongs.

Load additional references based on the task:

- End-to-end feature work, service structure or API calls: `references/data-flow.md`
- Routes, layouts, loading/error states, server vs client components: `references/routing-layout.md`
- React components, props, exports, handlers or composition: `references/components-patterns.md`
- User-facing text, namespaces or locale files: `references/i18n-content.md`
- Tailwind classes, theme tokens, shadcn/ui components or responsive layout: `references/ui-styling.md`

## Hard boundaries

- No domain logic in the web app: route ordering, check-in radius, trending score live in `packages/core` and are enforced by `apps/api`.
- Never call the VietMap APIs (search, place, route, matrix) from the browser; only the tilemap key (`NEXT_PUBLIC_VIETMAP_TILEMAP_KEY`) is public, and it only renders the map. Place data comes from `apps/api`.
- No SCSS, CSS Modules or CSS-in-JS; no hard-coded hex colors when a theme token exists.
