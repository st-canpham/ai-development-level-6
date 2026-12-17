---
paths:
  - "apps/api/**"
---

# apps/api rules

- Load the `nest-module` skill when adding a module, endpoint or provider.
- One folder per feature in `src/modules/`; controllers stay thin, services orchestrate, domain rules come from `@travel/core`.
- Validate input only with Zod DTOs built from `@travel/shared` schemas (`createZodDto`); no `class-validator`, no manual `if` validation in controllers.
- Map vendors are reached only through the `MAP_PROVIDER` token (`src/providers/map`); tests use `FakeMapProvider`, never the real Google API.
- Env vars are declared in `src/config/env.schema.ts` and `.env.example`, read through `ConfigService`; `GOOGLE_MAPS_API_KEY` never leaves the server.
- Business errors are HTTP exceptions carrying a stable `code` (e.g. `CHECKIN_TOO_FAR`), not plain strings.
- Strict TypeScript: no `any`, no non-null `!` to silence the compiler; handle the `undefined` case.
- Every endpoint has an e2e test that boots `AppModule` through `setupApp()`.
