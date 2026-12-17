## 1. Spec

- [x] 1.1 Commit the approved proposal, design, delta spec and tasks (`docs(auth): propose guest mode and Google sign-in`); verify `openspec validate add-guest-and-google-sign-in --strict` passes.

## 2. Stub commit (source files only)

- [x] 2.1 Add dependencies (`jose`, `cookie-parser`, `@types/cookie-parser`, dev `@electric-sql/pglite` in apps/api; dev `vitest` and Stryker packages in packages/core with `test`, `test:mutation` scripts and `stryker.config.mjs` like apps/api); verify `pnpm install` respects the 21-day release age without exclusions.
- [x] 2.2 `packages/db`: `users` and `sessions` tables in `schema.ts` and the migration from `drizzle-kit generate`; verify `pnpm --filter @travel/db db:migrate` applies it on the worktree database.
- [x] 2.3 `packages/shared`: Zod schemas `GoogleSignInRequest`, `RefreshRequest`, `LogoutRequest`, `TokenPairResponse`, `MeResponse`, `UserRole`, `AuthErrorCode`; verify `pnpm --filter @travel/shared build`.
- [x] 2.4 `packages/core/src/auth/`: signatures that throw `not implemented` for `refreshTokenExpiry`, `evaluateRefresh` (valid / reused / expired / revoked), `planGuestMerge` (upgrade / transfer / none), `checkOwnership`; verify `pnpm --filter @travel/core typecheck`.
- [x] 2.5 `apps/api`: env vars in `env.schema.ts` and `.env.example`; `GOOGLE_ID_TOKEN_VERIFIER` port with fake and jose adapters; `CLOCK` and `RANDOM_BYTES` providers; `USER_REPOSITORY`, `SESSION_REPOSITORY` ports with in-memory and Drizzle implementations; `OWNED_RESOURCE_TRANSFERS` token; `AuthModule` with `AuthController`, `MeController`, `AuthService`, `TokenService`, `AccessTokenGuard`, `@CurrentUser()`, `assertOwned()`; CORS `credentials: true` and `cookie-parser` in `setupApp()`. Method bodies throw `not implemented`; verify `pnpm typecheck` and that `GET /health` tests still pass.
- [x] 2.6 Commit (`feat(auth): stub auth API, domain and storage`) with source files only; check `git diff --cached --stat`.

## 3. Red tests (test-writer subagent, test files only)

- [ ] 3.1 Write tests citing PBI-1..PBI-7: core unit tests (`refreshTokenExpiry`, `evaluateRefresh`, `planGuestMerge`, `checkOwnership` with exact boundaries 2026-01-30T23:59:59Z / 2026-01-31T00:00:00Z), api service tests with in-memory repositories and the fake verifier, e2e tests `apps/api/test/auth.e2e.test.ts` booting `AppModule` through `setupApp()` (fixed clock 10:14:59 / 10:15:00, `X-Auth-Client: web` cookie cases), Drizzle repository tests on PGlite, shared schema tests; plus an unchanged-behavior test that `GET /health` needs no token. Verify every test fails at an assertion or at `not implemented`, and paste the red vitest summary below.
- [ ] 3.2 Commit (`test(auth): PBI-1..PBI-7 failing tests`) with test files and this `tasks.md` only; do not push.

Red summary:

```
(pasted by the test-writer)
```

## 4. Implementation (implementer subagent, source files only)

- [ ] 4.1 Core rules in `packages/core/src/auth/`; verify `pnpm --filter @travel/core test` is green.
- [ ] 4.2 Repositories (in-memory and Drizzle), token service, Google verifiers; verify their api tests are green.
- [ ] 4.3 `AuthService`, controllers, guard, `assertOwned()`, cookie transport and CORS; verify `pnpm --filter @travel/api test` is green, including `auth.e2e.test.ts`.
- [ ] 4.4 Web: `NEXT_PUBLIC_GOOGLE_CLIENT_ID` in `.env.example`, `ApiService` (`withCredentials`, `X-Auth-Client: web`, Bearer header, one retry after refresh on `401 AUTH_TOKEN_EXPIRED`), `AuthProvider`, GIS button, sign-out menu, non-blocking "Đăng nhập để lưu" banner, `next-intl` messages; verify `pnpm --filter @travel/web test` and a manual run with `pnpm dev` (guest session, sign-in with the dev OAuth client, sign-out).
- [ ] 4.5 Commit each step (`feat(auth): ...`) with source files only; verify `pnpm lint && pnpm typecheck && pnpm test` is green before pushing.

## 5. Review and gates

- [ ] 5.1 Run the `reviewer` subagent on the branch and fix every blocking finding.
- [ ] 5.2 Run `pnpm spec:check` and `pnpm test:mutation` for packages/core, packages/shared and apps/api; verify every score is at least 70%.
- [ ] 5.3 Open the PR with `.github/pull_request_template.md`, `Closes #13`, labels `type: feature`, `priority: p1 high`, `status: in review`; add `claude-review` and answer or fix every comment; verify CI is green.

## 6. Archive

- [ ] 6.1 Run `/openspec-archive-change add-guest-and-google-sign-in`; verify `openspec/specs/auth/spec.md` holds PBI-1..PBI-7 and `pnpm spec:check` passes.
