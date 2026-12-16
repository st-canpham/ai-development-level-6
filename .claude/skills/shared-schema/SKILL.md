---
name: shared-schema
description: Use when a request body, response body, query or form shape is needed by apps/api and/or apps/web - add or change it as a Zod schema in packages/shared instead of writing a TypeScript interface or a class-validator DTO.
---

# Shared Zod schema

`packages/shared` is the single source of truth for data that crosses the HTTP boundary. apps/api turns schemas into DTOs (`createZodDto`), apps/web uses them for React Hook Form (`zodResolver`) and for typing `ApiService` calls.

## Layout

```txt
packages/shared/src/
├── schemas/<feature>.schema.ts       # schemas + inferred types
├── schemas/<feature>.schema.test.ts  # boundary tests
└── index.ts                          # re-export every schema file
```

Reference: `schemas/geo.schema.ts` (`LatLngSchema`) and `schemas/health.schema.ts`.

## Rules

- Name schemas `<Thing>Schema` and export the type with the same base name: `export type CreatePlan = z.infer<typeof CreatePlanSchema>`.
- Reuse building blocks (`LatLngSchema`) instead of redefining fields.
- Put limits in the schema (`.min()`, `.max()`, `.int()`), not in controllers or components, so both sides reject the same input.
- Error codes and enum values shared by api and web are exported as `const` arrays + `z.enum`.
- Schemas describe shape and simple bounds only. Domain rules (distance, quota, ordering) belong in `packages/core`.
- No imports from apps or frameworks; this package must stay usable by a future mobile app.
- Changing an existing schema is an API contract change: check every consumer with a search for the schema name before editing, and call it out in the PR description.

## Test

Cover each boundary with `safeParse` (just inside and just outside each limit), as in `geo.schema.test.ts`. Run `pnpm --filter @travel/shared test`, then `pnpm build` so apps pick up the new `dist`.
