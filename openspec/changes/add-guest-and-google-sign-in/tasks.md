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

- [x] 3.1 Write tests citing PBI-1..PBI-7: core unit tests (`refreshTokenExpiry`, `evaluateRefresh`, `planGuestMerge`, `checkOwnership` with exact boundaries 2026-01-30T23:59:59Z / 2026-01-31T00:00:00Z), api service tests with in-memory repositories and the fake verifier, e2e tests `apps/api/test/auth.e2e.test.ts` booting `AppModule` through `setupApp()` (fixed clock 10:14:59 / 10:15:00, `X-Auth-Client: web` cookie cases), Drizzle repository tests on PGlite, shared schema tests; plus an unchanged-behavior test that `GET /health` needs no token. Verify every test fails at an assertion or at `not implemented`, and paste the red vitest summary below.
- [x] 3.2 Commit (`test(auth): PBI-1..PBI-7 failing tests`) with test files and this `tasks.md` only; do not push.

Red summary:

```
packages/core  (pnpm --filter @travel/core exec vitest run)
 Test Files  2 failed (2)
      Tests  60 failed (60)
 ❯ src/auth/session.test.ts  (45 tests | 45 failed)
 ❯ src/auth/identity.test.ts (15 tests | 15 failed)
 × PBI-1 PBI-5 refresh token expiry > PBI-1: a token issued at 2026-01-01T00:00:00Z with 30 days expires at 2026-01-31T00:00:00.000Z
   Error: not implemented  (refreshTokenExpiry src/auth/session.ts:17)
 × PBI-5 refresh token format > PBI-5: rejects a 44-character secret
   Error: not implemented  (parseRefreshToken src/auth/session.ts:28)
 × PBI-5 refresh decision > PBI-5: rejects as expired exactly at expiresAt (2026-01-31T00:00:00Z)
   Error: not implemented  (evaluateRefresh src/auth/session.ts:39)
 × PBI-3 guest merge plan > PBI-3: a guest G2 signing in to the account of U1 transfers to U1
   Error: not implemented  (planGuestMerge src/auth/identity.ts:27)
 × PBI-7 owner-only access > PBI-7: guest G1 gets RESOURCE_NOT_FOUND for a resource of guest G2
   Error: not implemented  (checkOwnership src/auth/identity.ts:37)

apps/api  (pnpm --filter @travel/api exec vitest run)
 Test Files  11 failed | 4 passed (15)
      Tests  191 failed | 42 passed (233)
 ❯ src/modules/auth/token.service.test.ts                                (22 | 22 failed)
 ❯ src/modules/auth/auth-errors.test.ts                                  ( 7 |  7 failed)
 ❯ src/modules/auth/ownership.test.ts                                    ( 3 |  3 failed)
 ❯ src/modules/auth/auth-transport.test.ts                               (15 | 15 failed)
 ❯ src/modules/auth/auth.service.test.ts                                 (31 | 31 failed)
 ❯ src/modules/auth/repositories/in-memory-user.repository.test.ts       (11 | 11 failed)
 ❯ src/modules/auth/repositories/in-memory-session.repository.test.ts    ( 9 |  9 failed)
 ❯ src/modules/auth/repositories/drizzle-repositories.test.ts (PGlite)   (17 | 17 failed)
 ❯ src/providers/google-identity/fake-google-id-token-verifier.test.ts   (23 | 23 failed)
 ❯ src/providers/google-identity/jose-google-id-token-verifier.test.ts   (16 | 16 failed)
 ❯ test/auth.e2e.test.ts                                                 (39 | 37 failed)
 × TokenService > PBI-4: a token issued at 10:00:00 is expired at 10:15:00
   Error: not implemented  (TokenService.signAccessToken)
 × PBI-7 resource not found response > PBI-7: RESOURCE_NOT_FOUND is a 404 with message "Resource not found"
   Error: not implemented  (authError)
 × auth transport > sendTokens > PBI-1: a web client gets the refresh token only as an HttpOnly cookie
   AssertionError: expected 500 to be 200
 × AuthService > PBI-3: guest G2 signing in to g-100 (user U1) moves its data to U1 and is deleted
   Error: not implemented  (InMemoryUserRepository.createFromGoogle)
 × DrizzleUserRepository on PGlite > PBI-3: mergeGuestInto runs transfers in the transaction, then deletes the guest and its sessions
   Error: not implemented  (DrizzleUserRepository.createGuest)
 × Google ID token verifier (jose) > PBI-2: rejects an audience other than this client ID
   Error: not implemented  (JoseGoogleIdTokenVerifier.verify)
 × auth API (e2e) > PBI-2: the body {} answers 400
   AssertionError: expected 500 to be 400
 × auth API (e2e) > PBI-4: a token issued at 10:00:00 answers 200 at 10:14:59 and 401 AUTH_TOKEN_EXPIRED at 10:15:00
   AssertionError: expected 500 to be 201
 × auth API (e2e) > PBI-5: no body and no cookie answers 401 REFRESH_TOKEN_INVALID
   AssertionError: expected 400 to be 401   (the global ZodValidationPipe rejects a missing body today)
 × auth API (e2e) > PBI-6: a web logout answers 204 and clears the cookie (Max-Age=0, Path=/auth)
   Error: no refresh_token cookie
 × auth API (e2e) > PBI-7: guest G1 requesting a resource of guest G2 gets 404 RESOURCE_NOT_FOUND
   AssertionError: expected 500 to be 201

Expected green (declarative or unchanged behavior):
 ✓ packages/shared/src/schemas/auth.schema.test.ts  (55 shared tests pass, 3 files incl. geo/health)
 ✓ apps/api/src/config/env.schema.test.ts           (23, updated for the auth env vars)
 ✓ apps/api/test/auth.e2e.test.ts > unchanged behavior > GET /health needs no access token
 ✓ apps/api/test/auth.e2e.test.ts > unchanged behavior > CORS allows credentials for the configured web origin only
 ✓ existing: health.service.test.ts, health.e2e.test.ts, fake-map.provider.test.ts
```

## 4. Implementation (implementer subagent, source files only)

- [x] 4.1 Core rules in `packages/core/src/auth/`; verify `pnpm --filter @travel/core test` is green.
- [x] 4.2 Repositories (in-memory and Drizzle), token service, Google verifiers; verify their api tests are green.
- [x] 4.3 `AuthService`, controllers, guard, `assertOwned()`, cookie transport and CORS; verify `pnpm --filter @travel/api test` is green, including `auth.e2e.test.ts`.
- [x] 4.4 Web: `NEXT_PUBLIC_GOOGLE_CLIENT_ID` in `.env.example`, `ApiService` (`withCredentials`, `X-Auth-Client: web`, Bearer header, one retry after refresh on `401 AUTH_TOKEN_EXPIRED`), `AuthProvider`, GIS button, sign-out menu, non-blocking "Đăng nhập để lưu" banner, `next-intl` messages; verify `pnpm --filter @travel/web test` and a manual run with `pnpm dev` (guest session, sign-in with the dev OAuth client, sign-out).
- [x] 4.5 Commit each step (`feat(auth): ...`) with source files only; verify `pnpm lint && pnpm typecheck && pnpm test` is green before pushing.

## 5. Review and gates

- [x] 5.1 Run the `reviewer` subagent on the branch and fix every blocking finding.
- [x] 5.2 Run `pnpm spec:check` and `pnpm test:mutation` for packages/core, packages/shared and apps/api; verify every score is at least 70%.
- [ ] 5.3 Open the PR with `.github/pull_request_template.md`, `Closes #13`, labels `type: feature`, `priority: p1 high`, `status: in review`; add `claude-review` and answer or fix every comment; verify CI is green.
- [ ] 5.4 Claude review: refresh rotation as a compare-and-set. Spec scenario "Two refreshes with the same token at once" (PBI-5) and design note; signature commit (`SessionRepository.rotate` takes the expected hash and returns whether it rotated); red tests by the `test-writer`; implementation by the `implementer`.

  Red summary (`pnpm --filter @travel/api test`, against the signature commit where `rotate` still rotates unconditionally and answers `true`; `pnpm --filter @travel/api typecheck` passes):

  ```
  Test Files  4 failed | 11 passed (15)
       Tests  11 failed | 234 passed (245)
  repositories/in-memory-session.repository.test.ts  (4 failed)
  repositories/drizzle-repositories.test.ts (PGlite) (4 failed, same 4 cases)
   × PBI-5: rotate with another expected hash answers false and changes nothing
   × PBI-5: a second rotate expecting the replaced hash answers false and keeps the first rotation
   × PBI-5: rotate of a revoked session answers false and changes nothing
   × PBI-5: rotate of an unknown id answers false and changes nothing
     AssertionError: expected true to be false // Object.is equality
  auth.service.test.ts (2 failed)
   × PBI-5: two refreshes with R1 at once: one gets a new pair, the other REFRESH_TOKEN_INVALID, and the session ends
     AssertionError: expected [ 'fulfilled', 'fulfilled' ] to deeply equal [ 'fulfilled', 'rejected' ]
   × PBI-5: when rotate answers false, refresh is REFRESH_TOKEN_INVALID and the session ends
     AssertionError: expected 'resolved' to deeply equal { status: 401, …(1) }
  test/auth.e2e.test.ts (1 failed)
   × PBI-5: two refreshes with R1 at once answer one 200 and one 401 REFRESH_TOKEN_INVALID; the 200 token then gets 401
     AssertionError: expected [ 200, 200 ] to deeply equal [ 200, 401 ]

  Expected green:
   ✓ both repositories > PBI-5: rotate with the stored hash replaces hash, expiry and last use and answers true
   ✓ auth.service.test.ts > PBI-5: refresh passes the stored hash of R1 as the expected hash
  ```

  The race is deterministic in the service and e2e tests: a `findById` spy holds each read until both refreshes have read the session, so both reads happen before either write (e2e asserts 2 reads).
- [ ] 5.5 Claude review: access tokens after sign-out stay valid until they expire; documented as an accepted risk in `design.md` (no code change); reply on the comment.
- [ ] 5.6 `dependency-review`: `drizzle-orm` `^0.44.7` has GHSA-gpj5-g38j-94v9 (high); raise it to `^0.45.2` in `packages/db` and `apps/api`; verify `pnpm test` and the Drizzle PGlite tests.

## 6. Archive

- [ ] 6.1 Run `/openspec-archive-change add-guest-and-google-sign-in`; verify `openspec/specs/auth/spec.md` holds PBI-1..PBI-7 and `pnpm spec:check` passes.
