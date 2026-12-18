---
paths:
  - "packages/core/**"
---

# packages/core rules

- Pure TypeScript only: no imports from NestJS, Next.js, React, Drizzle, Axios, `fs`, `process.env`, `Date.now()` or `Math.random()`. Pass time, randomness and data in as arguments.
- Every exported function is deterministic and covered by unit tests in a sibling `*.test.ts`.
- Domain rules live here once and are reused by apps/api (and later mobile); never duplicate them in apps.
- Inputs use types from `@travel/shared` (e.g. `LatLng`); return plain data or a typed result, and represent business failures with explicit error codes instead of throwing strings.
- Tests assert exact values and boundaries (just inside / just outside a limit) so mutation testing can kill mutants.
- Every behavior comes from an OpenSpec requirement; test titles start with its ID (`describe('REQ-11-1 ...')`), and `pnpm --filter @travel/core test:mutation` stays at 70% or more.
