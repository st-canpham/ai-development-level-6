---
name: nest-module
description: Use when adding a new NestJS module, controller, service, endpoint or provider in apps/api (for example plans, checkins, places, trending), so the module follows the project layout, validates with Zod DTOs from @travel/shared, documents itself in Swagger and ships with tests.
---

# NestJS module

Reference implementation: `apps/api/src/modules/health/` (module, controller, service, DTO) and `apps/api/test/health.e2e.test.ts`.

## Layout

```txt
apps/api/src/modules/<feature>/
├── <feature>.module.ts
├── <feature>.controller.ts      # HTTP only: route, DTO in/out, Swagger decorators
├── <feature>.service.ts         # use case: calls packages/core + MapProvider (+ db later)
├── <feature>.dto.ts             # createZodDto(<Schema> from @travel/shared)
└── <feature>.service.test.ts    # unit test with FakeMapProvider
apps/api/test/<feature>.e2e.test.ts  # Supertest through setupApp()
```

Register the module in `src/app.module.ts`. Names: folder and files kebab-case, classes `PascalCase` + suffix (`PlanService`).

## Steps

1. **Schema first**: add or reuse the request/response Zod schema in `packages/shared` (use the `shared-schema` skill).
2. **DTO**: `export class CreatePlanDto extends createZodDto(CreatePlanSchema) {}`. Validation runs through the global `ZodValidationPipe` (`APP_PIPE` in `app.module.ts`); do not add `class-validator`.
3. **Controller**: thin. `@ApiTags`, `@ApiOkResponse`/`@ApiCreatedResponse({ type: Dto })`, no business logic, no try/catch for flow control.
4. **Service**: orchestrates. Domain rules are imported from `@travel/core`; if a rule does not exist yet, add it there test-first instead of writing it in the service.
5. **External data**: inject the map port with `@Inject(MAP_PROVIDER) private readonly map: MapProvider`. Never import a vendor adapter directly.
6. **Errors**: throw Nest HTTP exceptions with a stable machine code, e.g. `new UnprocessableEntityException({ code: 'CHECKIN_TOO_FAR', message })`.
7. **Config**: read env through `ConfigService<Env, true>`; add new variables to `src/config/env.schema.ts` and `apps/api/.env.example`.
8. **Tests**: service unit test with `FakeMapProvider`; e2e test that boots `AppModule` + `setupApp()` and asserts the response against the shared Zod schema.

## Checklist before finishing

- `pnpm --filter @travel/api test` and `pnpm --filter @travel/api typecheck` pass.
- `GET /docs-json` lists the new route with request/response schemas.
- No secret or vendor key reaches a response body or log line.
