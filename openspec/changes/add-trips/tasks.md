## 1. Spec

- [x] 1.1 Commit the approved proposal, design, delta spec and tasks (`docs(trips): propose trips`); verify `pnpm exec openspec validate add-trips --strict` passes (`pnpm spec:check` stays red until the tests cite REQ-46-1 to REQ-46-7).

## 2. Stub commit (source files only)

- [x] 2.1 `packages/shared/src/schemas/trips.schema.ts` (exported from `index.ts`): the constants and schemas of the design's "Shared schemas" table, complete (schemas are declarations; their tests come in step 3).
- [x] 2.2 `packages/db`: `trips` table in `schema.ts` (columns with the five destination columns, check and index of the design) and the generated migration; verify `pnpm --filter @travel/db db:migrate` applies it on the worktree database.
- [x] 2.3 `apps/api/src/modules/trips`: `trip.repository.interface.ts` (`create`, `findById`, `listByOwner`, `update`, `delete`, `transferOwner`), `InMemoryTripRepository`, `DrizzleTripRepository` and `TripsTransfer` whose methods throw `not implemented`; `TripsDataModule`; `trips.dto.ts`; `TripsService` (injects the `MAP_PROVIDER` port) with methods throwing `not implemented`; `TripsController` with the five routes behind `AccessTokenGuard` and Swagger decorators; `TripsModule` in `AppModule`; `AuthModule` provides `OWNED_RESOURCE_TRANSFERS` with the trips transfer.
- [x] 2.4 `apps/web` UI contract: `ENDPOINT.trips`, `shared/services/trip.service.ts` (methods throwing `not implemented`), the home page `/` as the create form (destination combobox reusing the suggestion list of place search, two date inputs, "Số ngày"), routes `/trips` and `/trips/[tripId]` with component shells carrying the roles and names of the design's "Web UI contract" table, the header link, `messages/{vi,en}/trips.json` registered in `i18n/config.ts` and the changed `home.json`; shadcn `input`, `label`, `card` through `pnpm --filter @travel/web ui:add` if missing.
- [x] 2.5 Commit (`feat(trips): stub trips API, storage and UI contract`) with source files only; check `git diff --cached --stat`; verify `pnpm lint && pnpm typecheck` pass and the existing tests are still green, or list the existing tests the stub breaks for step 3.

Stub notes:

- The stub breaks no existing test (lint, typecheck, `pnpm test`, 20 browser e2e green).
- `db:migrate` in a worktree needs `DATABASE_URL` of the worktree database in the shell; without it drizzle-kit targets the main database.
- Until 4.1, a guest merging into an existing Google account answers `500` on a real database, because the registered `TripsTransfer` throws.
- `PATCH /trips/:tripId` takes its body unvalidated; `TripsService.update` validates it after the ownership check (design flow 2). `ApiService` on the web has no `patch` yet.

## 3. Red tests (test-writer subagent, test files only)

- [ ] 3.1 Write tests citing REQ-46-1 to REQ-46-7: shared schema tests (`destinationPlaceId` empty, 512 and 513 characters, a space or an accent; name 0, 1, 100, 101 characters and trimming; `dayCount` 0, 1, 30, 31, 2.5, a string; `startDate` `2027-02-30`, `2028-02-29`, `15/01/2027`, `2027-1-5`, `null`; empty update); `InMemoryTripRepository` tests; `TripsService` tests with the in-memory repository and a stub map provider (every scenario, default name from the destination, `404 PLACE_NOT_FOUND` and `502 MAP_PROVIDER_UNAVAILABLE` creating no trip, 0 provider calls on `400` and `401`, ownership before body validation on `PATCH`); a unit test of the web helper that turns the two dates into `startDate` and `dayCount` (same day is 1, 15/01 to 17/01 is 3, 30 and 31 days, end before start); `apps/api/test/trips.e2e.test.ts` against PostgreSQL (every endpoint and status of the design's table, list order, guest merge into a new and into an existing Google account, a signed-in user's trips not moving, `DrizzleTripRepository` through the endpoints).
- [ ] 3.2 Browser e2e `apps/web/test/e2e/trips.spec.ts` with `test`/`expect` from `support/fixtures.ts`: happy path (REQ-46-1, REQ-46-3: a person without an account opens `/`, types "cầu rồng" in "Bạn muốn đi đâu?", picks "Cầu Rồng", types 3 in "Số ngày", presses "Bắt đầu lên kế hoạch", lands on the trip page with the heading "Cầu Rồng" and "Ngày 1", "Ngày 2", "Ngày 3", and `/trips` lists the trip); dates (REQ-46-1: with "Ngày đi" 15/01/2027 and "Ngày về" 17/01/2027 the form shows "3 ngày", hides "Số ngày", and the trip page shows "Ngày 1 · 15/01/2027" to "Ngày 3 · 17/01/2027"); failures (REQ-46-2: 31 in "Số ngày" shows "Số ngày từ 1 đến 30.", and pressing the button without picking a suggestion shows "Chọn một điểm đến trong danh sách."; nothing is created; REQ-46-1: when `POST /trips` answers `502` the alert "Không tạo được chuyến đi." shows); change and delete (REQ-46-4, REQ-46-5: rename to "Huế mùa xuân", set start date 15/01/2027 so day 2 reads "Ngày 2 · 16/01/2027", delete through the confirmation dialog, the list is empty); sign-in (REQ-46-7: a guest creates a trip, signs in with `signInWithGoogle`, the trip is still listed); not found (REQ-46-3: `/trips/3f2b8c1e-5d4a-4e6f-9a7b-1c2d3e4f5a6b` shows "Không tìm thấy chuyến đi.").
- [ ] 3.3 Paste the failing vitest summary and the failing Playwright summary here, then commit (`test(trips): REQ-46-1..REQ-46-7 failing tests`) with test files and this `tasks.md` only; do not push.

## 4. Implementation (implementer subagent, source files only)

- [ ] 4.1 `InMemoryTripRepository`, `DrizzleTripRepository`, `TripsTransfer`; verify the repository tests are green.
- [ ] 4.2 `TripsService` and `TripsController` (ownership through `assertOwned`, malformed id as `404`, ownership before body validation on `PATCH`); verify `pnpm --filter @travel/api test` is green, including `trips.e2e.test.ts` and the existing auth tests.
- [ ] 4.3 Web: `TripService`, the home page form (destination suggestions, date rules, field errors, redirect to the new trip), `/trips` (list, empty state, load error with retry), `/trips/[tripId]` (days with dates, edit, delete dialog, not found); verify `pnpm test:e2e` is green.
- [ ] 4.4 Docs: `CLAUDE.md` Boundaries line on VietMap data (name, address and coordinates are stored with the `ref_id`; written terms still to be obtained), `README.md` feature list; verify `pnpm format` leaves no diff.
- [ ] 4.5 Commit each step (`feat(trips): ...`, `docs(trips): ...`) with source files only; verify `pnpm lint && pnpm typecheck && pnpm test` is green before pushing.

## 5. Review and gates

- [ ] 5.1 Manual check on the worktree (`pnpm dev`, also once with `MAP_PROVIDER=vietmap` set by the owner): create from the home page with and without dates, rename, change days, set and clear the start date, delete; create as a guest and sign in with Google; `/docs` lists the five endpoints with Bearer auth.
- [ ] 5.2 Run the `reviewer` subagent on the branch and fix every blocking finding (spec first when behavior changes).
- [ ] 5.3 Run `pnpm spec:check`, `pnpm test:e2e` and `pnpm test:mutation` for `packages/shared` and `apps/api`; verify every mutation score is at least 70%.
- [ ] 5.4 Open the PR with `.github/pull_request_template.md`, `Closes #46`, labels `type: feature`, `priority: p1 high`, `status: in review` (issue #46 to `status: in review` too); add `claude-review` and answer or fix every comment; verify CI is green.
- [ ] 5.5 Archive with `/openspec-archive-change add-trips` before the merge.
