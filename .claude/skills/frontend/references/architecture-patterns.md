# Architecture Patterns

Use this reference to answer: "Where does this code belong?"

The split follows the team boilerplate (`core/`, `shared/`, `config/`, `stylesheet/`). The boilerplate's `pages/` folder becomes the Next.js `app/` router folder.

## Top-Level Folders

```txt
apps/web/
├── messages/<locale>/<namespace>.json   # i18n text (vi, en)
└── src/
    ├── app/          # Next.js routes only: page.tsx, layout.tsx, plus route-private _components/ and _hooks/
    ├── core/         # infrastructure: services/api.service.ts, hooks not tied to a feature, helpers
    ├── shared/       # reusable UI (components/), domain services (services/), web view models (models/), contexts
    ├── config/       # environment.ts, endpoint.ts, map.ts
    ├── i18n/         # next-intl request config and locale list
    ├── stylesheet/   # global SCSS (see ui-styling.md)
    └── types/        # ambient declarations for untyped packages (e.g. goong-js)
```

Use path aliases for any cross-folder import: `@app/*`, `@core/*`, `@shared/*`, `@config/*`, `@stylesheet/*`, `@i18n/*` (defined in `apps/web/tsconfig.json`).

## `app/` (routes)

```txt
app/
├── layout.tsx              # root shell: Header + <main> + Footer, NextIntlClientProvider
├── page.tsx                # home
└── map/
    ├── page.tsx            # Server Component route entry (default export)
    ├── _components/        # route-private components (TravelMap.tsx is 'use client')
    └── _hooks/             # route-private hooks (use<Feature>.ts)
```

Folders starting with `_` are private to the route and never become URLs. A component used by two routes moves to `shared/components/`.

## `core/`

Infrastructure shared by the whole app: `ApiService` (Axios), auth/session helpers (later), generic hooks. No page-specific UI.

## `shared/`

- `components/layout|common|partials` — presentational components; props only, no fetching, no infra imports.
- `services/<feature>.service.ts` — class per feature, calls `ApiService` (see data-flow.md).
- `models/` — web-only view models. Request/response shapes come from `@travel/shared`, not redefined here.
- `contexts/` — cross-cutting React state.

## Where does it go?

| Code | Place |
| --- | --- |
| Domain rule (route order, check-in radius, trending) | `packages/core` (not the web app) |
| Request/response schema used by api and web | `packages/shared` |
| HTTP call + raw-to-view mapping | `shared/services/<feature>.service.ts` |
| Loading/error state for one route | `app/<route>/_hooks/` |
| Map rendering | `app/<route>/_components/` (`'use client'`), config in `config/map.ts` |
