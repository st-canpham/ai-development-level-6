# Travel Map Planner - Development Guide

Web app to plan trips on a map: place suggestions, trending places, ordered routes, quick check-in and social sharing. Built as a lab for the company "AI-Driven Development" playbook (currently at L1). Mobile apps come later, so every business rule must be reachable through the HTTP API.

## Commands

Run from the repo root (pnpm only; npm is blocked on this machine).

```sh
pnpm dev          # web :3000, api :3001 (Swagger at /docs), package watchers
pnpm build        # turbo build (packages first, then apps)
pnpm typecheck
pnpm test         # vitest in every workspace
pnpm lint         # eslint . --max-warnings 0 (warnings break the build)
pnpm format       # prettier --write . && eslint . --fix
pnpm --filter @travel/api test   # one workspace
```

## Layout

```
apps/web/          Next.js 16 App Router + Tailwind v4 + shadcn/ui: UI, Goong map, share pages. No domain logic.
apps/api/          NestJS 11: use cases, validation, auth, Goong REST calls.
packages/core/     Pure domain logic (route order, check-in, trending, suggestions). Strict TS.
packages/shared/   Zod schemas + types for every HTTP request/response.
packages/db/       Drizzle schema/migrations (PostgreSQL + PostGIS); connection arrives in L2.
packages/config/   Shared ESLint base (team rules) and tsconfig presets.
```

Packages are built to `dist/` (CommonJS) and consumed by apps through `workspace:*`; after changing a package, `pnpm build` (or `pnpm dev` watchers) is needed before apps see it.

## Boundaries

- Domain rules live once in `packages/core`, are enforced in `apps/api`, and are never re-implemented in `apps/web`.
- Data shapes crossing HTTP are Zod schemas in `packages/shared`; no hand-written duplicate interfaces or `class-validator` DTOs.
- Map vendors are behind the `MAP_PROVIDER` port (`apps/api/src/providers/map`). Tests use `FakeMapProvider` and never call Goong.
- `GOONG_API_KEY` (REST) exists only in `apps/api`. The web app gets only `NEXT_PUBLIC_GOONG_MAP_KEY` (map tiles).
- Never commit `.env*` files other than `.env.example`.

## Conventions

Team conventions come from the boilerplate `st-fe-rd/b-react-vite-ts`: `.editorconfig`, `.prettierrc` (single quotes, semicolons, trailing commas, 80 cols) and the ESLint rule set in `packages/config/eslint/base.mjs` are copied 1:1 - do not loosen them. Scoped details are in `.claude/rules/` (web, api, core).

**Exception:** `apps/web` styles with **Tailwind CSS v4 + shadcn/ui** instead of the boilerplate's global SCSS, to build UI fast without designing a component system. Add components with `pnpm --filter @travel/web ui:add <name>` (pins the CLI and fixes its `cn` import); see the `frontend` skill's `ui-styling.md`.

`apps/web` keeps the boilerplate's non-strict tsconfig; `apps/api` and `packages/*` are strict.

## Dependencies

- pnpm enforces a 21-day minimum release age: use caret ranges that allow older releases; never bypass the policy.
- Pinned majors on purpose: TypeScript `~6.0` (typescript-eslint and eslint-config-next support `<6.1`), NestJS 11 (nestjs-zod peer range), ESLint 9 (team boilerplate). Shared versions live in the `catalog:` of `pnpm-workspace.yaml`.

## Skills

- `frontend` - any change in `apps/web`.
- `nest-module` - new module, endpoint or provider in `apps/api`.
- `shared-schema` - new or changed request/response/form shape.

## Workflow

- Run `pnpm lint && pnpm typecheck && pnpm test` before committing.
- Commit messages follow Conventional Commits (`feat:`, `fix:`, `chore:`, `docs:`, `test:`).
- PRs use `.github/pull_request_template.md`.
