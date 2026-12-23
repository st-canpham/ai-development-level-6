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

- [x] 3.1 Write tests citing REQ-46-1 to REQ-46-7: shared schema tests (`destinationPlaceId` empty, 512 and 513 characters, a space or an accent; name 0, 1, 100, 101 characters and trimming; `dayCount` 0, 1, 30, 31, 2.5, a string; `startDate` `2027-02-30`, `2028-02-29`, `15/01/2027`, `2027-1-5`, `null`; empty update); `InMemoryTripRepository` tests; `TripsService` tests with the in-memory repository and a stub map provider (every scenario, default name from the destination, `404 PLACE_NOT_FOUND` and `502 MAP_PROVIDER_UNAVAILABLE` creating no trip, 0 provider calls on `400` and `401`, ownership before body validation on `PATCH`); a unit test of the web helper that turns the two dates into `startDate` and `dayCount` (same day is 1, 15/01 to 17/01 is 3, 30 and 31 days, end before start); `apps/api/test/trips.e2e.test.ts` against PostgreSQL (every endpoint and status of the design's table, list order, guest merge into a new and into an existing Google account, a signed-in user's trips not moving, `DrizzleTripRepository` through the endpoints).
- [x] 3.2 Browser e2e `apps/web/test/e2e/trips.spec.ts` with `test`/`expect` from `support/fixtures.ts`: happy path (REQ-46-1, REQ-46-3: a person without an account opens `/`, types "cầu rồng" in "Bạn muốn đi đâu?", picks "Cầu Rồng", types 3 in "Số ngày", presses "Bắt đầu lên kế hoạch", lands on the trip page with the heading "Cầu Rồng" and "Ngày 1", "Ngày 2", "Ngày 3", and `/trips` lists the trip); dates (REQ-46-1: with "Ngày đi" 15/01/2027 and "Ngày về" 17/01/2027 the form shows "3 ngày", hides "Số ngày", and the trip page shows "Ngày 1 · 15/01/2027" to "Ngày 3 · 17/01/2027"); failures (REQ-46-2: 31 in "Số ngày" shows "Số ngày từ 1 đến 30.", and pressing the button without picking a suggestion shows "Chọn một điểm đến trong danh sách."; nothing is created; REQ-46-1: when `POST /trips` answers `502` the alert "Không tạo được chuyến đi." shows); change and delete (REQ-46-4, REQ-46-5: rename to "Huế mùa xuân", set start date 15/01/2027 so day 2 reads "Ngày 2 · 16/01/2027", delete through the confirmation dialog, the list is empty); sign-in (REQ-46-7: a guest creates a trip, signs in with `signInWithGoogle`, the trip is still listed); not found (REQ-46-3: `/trips/3f2b8c1e-5d4a-4e6f-9a7b-1c2d3e4f5a6b` shows "Không tìm thấy chuyến đi.").
- [x] 3.3 Paste the failing vitest summary and the failing Playwright summary here, then commit (`test(trips): REQ-46-1..REQ-46-7 failing tests`) with test files and this `tasks.md` only; do not push.

Red summary (vitest):

```
pnpm --filter @travel/<package> test, one package at a time (2026-12-23, stub commit 94fdfd2f)

@travel/api     Test Files  3 failed | 21 passed (24)    Tests  140 failed | 437 passed (577)
@travel/web     Test Files  2 failed | 9 passed (11)     Tests  74 failed | 133 passed (207)
@travel/shared  Test Files  5 passed (5)                 Tests  203 passed (203)
@travel/core    Test Files  2 passed (2)                 Tests  60 passed (60)   (unchanged)
@travel/db      Test Files  1 passed (1)                 Tests  2 passed (2)     (unchanged)
pnpm test:scripts  67 passed, 0 failed                                           (unchanged)

Per file of this change (failed | passed):
  apps/api/test/trips.e2e.test.ts                                             59 | 0
  apps/api/src/modules/trips/trips.service.test.ts                            57 | 0
  apps/api/src/modules/trips/repositories/in-memory-trip.repository.test.ts   24 | 0
  apps/web/src/shared/utils/trip-dates.test.ts                                45 | 0
  apps/web/src/shared/services/trip.service.test.ts                           29 | 0
  packages/shared/src/schemas/trips.schema.test.ts                             0 | 84

Every failing file is new; every test that existed before is green. Every
failure is an assertion or the `not implemented` throw (no import, type or
syntax error; `pnpm lint`, `pnpm typecheck` and `pnpm spec:check` pass: 28
requirement IDs, all cited by tests). First message of each group:

 FAIL  src/modules/trips/repositories/in-memory-trip.repository.test.ts > REQ-46-1 InMemoryTripRepository.create and findById > REQ-46-1: create stores the trip with a UUID id and createdAt equal to updatedAt
Error: not implemented
 ❯ InMemoryTripRepository.create src/modules/trips/repositories/in-memory-trip.repository.ts:16:11
 (the 24 tests fail there, or at InMemoryTripRepository.findById :21 for the empty repository)

 FAIL  src/modules/trips/trips.service.test.ts > REQ-46-1 TripsService.create > REQ-46-1: guest G1 creating { destinationPlaceId: "fake-cau-rong", dayCount: 3 } gets the trip "Cầu Rồng" with the destination of the map provider
Error: not implemented
 ❯ TripsService.create src/modules/trips/trips.service.ts:37:11
 FAIL  src/modules/trips/trips.service.test.ts > REQ-46-1 TripsService.create > REQ-46-1: a place the map provider does not know (fake-khong-co) is 404 PLACE_NOT_FOUND and no trip is created
AssertionError: expected Error: not implemented to be an instance of HttpException
 FAIL  src/modules/trips/trips.service.test.ts > REQ-46-1 TripsService.create > REQ-46-1: an error that is not a MapProviderError is not answered as 502, and no trip is created
AssertionError: expected Error: not implemented to be TypeError: a bug in the adapter // Object.is equality
 FAIL  src/modules/trips/trips.service.test.ts > REQ-46-3 TripsService.list and get > REQ-46-3: G1 who has created no trip gets { trips: [] }
Error: not implemented
 ❯ TripsService.list src/modules/trips/trips.service.ts:43:11
 (the others fail at TripsService.create :37, called to make the trip of the scenario)

 FAIL  test/trips.e2e.test.ts > trips API (e2e, PostgreSQL) > REQ-46-1 create a trip > REQ-46-1: guest G1 posting { destinationPlaceId: "fake-cau-rong", dayCount: 3 } gets 201 with the trip "Cầu Rồng", and reads the same trip back
AssertionError: expected 500 to be 201 // Object.is equality
 FAIL  test/trips.e2e.test.ts > trips API (e2e, PostgreSQL) > REQ-46-1 create a trip > REQ-46-1: while the map provider fails, the post answers 502 MAP_PROVIDER_UNAVAILABLE and G1 has no trip
AssertionError: expected 500 to be 502 // Object.is equality
 FAIL  test/trips.e2e.test.ts > trips API (e2e, PostgreSQL) > REQ-46-2 trip field validation > REQ-46-2: a post with dayCount 31 answers 400, the map provider receives 0 calls and G1 has no trip
AssertionError: expected 500 to be 200 // Object.is equality
 (the post answers 400 already: the validation pipe is in the stub; the list after it does not)
 FAIL  test/trips.e2e.test.ts > trips API (e2e, PostgreSQL) > REQ-46-2 trip field validation > REQ-46-2: dayCount 1 and dayCount 30 answer 201
AssertionError: expected [ 500, 500 ] to deeply equal [ 201, 201 ]
 FAIL  test/trips.e2e.test.ts > trips API (e2e, PostgreSQL) > REQ-46-3 read own trips > REQ-46-3: the id 3f2b8c1e-5d4a-4e6f-9a7b-1c2d3e4f5a6b, which no trip has, and the id "abc" both answer 404 RESOURCE_NOT_FOUND
AssertionError: expected 500 to be 404 // Object.is equality
 FAIL  test/trips.e2e.test.ts > trips API (e2e, PostgreSQL) > REQ-46-6 trip endpoints need an access token > REQ-46-6: GET /trips without an Authorization header answers 401 AUTH_REQUIRED, while the same call with a guest token answers 200
AssertionError: expected 500 to be 200 // Object.is equality
 (the 401 answers already: the guard is in the stub; each REQ-46-6 test also needs a trip or a list)
 FAIL  test/trips.e2e.test.ts > trips API (e2e, PostgreSQL) > REQ-46-7 trips of a guest follow the sign-in > REQ-46-7: guest G2 with "Đà Lạt" and "Sa Pa" signing in to g-100, whose user U1 owns "Huế", gives U1 the 3 trips with the ids unchanged
AssertionError: expected 500 to be 201 // Object.is equality
 (33 tests fail at "expected 500 to be 201", the post that makes the trip of the scenario)

 FAIL  src/shared/utils/trip-dates.test.ts > REQ-46-1 toTripDates without dates: the number typed in "Số ngày" > REQ-46-1: "3" with both dates empty is a trip of 3 days without a start date
Error: not implemented
 ❯ toTripDates src/shared/utils/trip-dates.ts:30:9
 FAIL  src/shared/utils/trip-dates.test.ts > REQ-46-3 formatTripDayDate: the date of day n as dd/MM/yyyy > REQ-46-3: days 1, 2 and 3 of 2027-01-15 are 15/01/2027, 16/01/2027 and 17/01/2027
Error: not implemented
 ❯ formatTripDayDate src/shared/utils/trip-dates.ts:44:9

 FAIL  src/shared/services/trip.service.test.ts > REQ-46-1 TripService.createTrip > REQ-46-1: posts { destinationPlaceId: "fake-cau-rong", dayCount: 3 } to /trips as the guest and resolves to the created trip
Error: not implemented
 ❯ TripService.createTrip src/shared/services/trip.service.ts:18:11
 FAIL  src/shared/services/trip.service.test.ts > REQ-46-1 TripService.createTrip > REQ-46-1: rejects with the 502 MAP_PROVIDER_UNAVAILABLE answer of the api
AssertionError: expected Error: not implemented to be an instance of AxiosError
 FAIL  src/shared/services/trip.service.test.ts > REQ-46-3 TripService.listTrips and getTrip > REQ-46-3: an id typed in the address bar is encoded in the path ("a/b?c" is one path part)
AssertionError: expected [] to deeply equal [ 'trips/a%2Fb%3Fc' ]
 FAIL  src/shared/services/trip.service.test.ts > REQ-46-3 TripService.isTripNotFound > REQ-46-3: true for the 404 RESOURCE_NOT_FOUND answer
Error: not implemented
 ❯ TripService.isTripNotFound src/shared/services/trip.service.ts:60:11

Green by design: packages/shared/src/schemas/trips.schema.test.ts (84 passed).
The schemas are declarations and were complete in the stub commit (task 2.1),
as for the places schema; the tests pin every limit of REQ-46-2 (name 0, 1,
100, 101 and trimming; dayCount 0, 1, 30, 31, 2.5, text; startDate 2027-02-30,
2028-02-29, 15/01/2027, 2027-1-5, null; destinationPlaceId empty, 512, 513, a
space, an accent; missing fields; empty update) for the mutation gate.

trips.e2e.test.ts runs on PGlite with migrations 0001 and 0002 (CI unit tests
have no PostGIS, as drizzle-repositories.test.ts). It overrides only the
database connection, the map provider, the Google verifier and the clock: the
Drizzle user, session and trip repositories and the registered TripsTransfer
are the real ones.
```

Red summary (Playwright):

```
pnpm test:e2e -- trips.spec.ts (2026-12-23; the api and the web start, the whole suite runs)

  8 failed
  20 passed (40.9s)   (the 20 older tests of auth.spec.ts, map.spec.ts and place-search.spec.ts)

All 8 are in test/e2e/trips.spec.ts and fail at an `expect` on an element the
shells do not render yet:

  x REQ-46-1 REQ-46-3: a person without an account picks "Cầu Rồng", types 3 days, lands on the trip page with "Ngày 1" to "Ngày 3", and /trips lists the trip
    Error: expect(locator).toBeVisible() failed
    Locator: getByRole('option', { name: 'Cầu Rồng', exact: true })
    Expected: visible    Error: element(s) not found
  x REQ-46-1: with "Ngày đi" 15/01/2027 and "Ngày về" 17/01/2027 the form shows "3 ngày" and hides "Số ngày", and the trip page shows "Ngày 1 · 15/01/2027" to "Ngày 3 · 17/01/2027"
    (same: the option "Cầu Rồng" is not found)
  x REQ-46-2: 31 in "Số ngày" shows "Số ngày từ 1 đến 30." and nothing is created
    (same: the option "Cầu Rồng" is not found)
  x REQ-46-2: pressing "Bắt đầu lên kế hoạch" without picking a suggestion shows "Chọn một điểm đến trong danh sách." and nothing is created
    Error: expect(locator).toBeVisible() failed
    Locator: getByText('Chọn một điểm đến trong danh sách.', { exact: true })
    Expected: visible    Error: element(s) not found
  x REQ-46-1: when POST /trips answers 502 the alert "Không tạo được chuyến đi." shows and the person stays on the home page
    (same: the option "Cầu Rồng" is not found)
  x REQ-46-4 REQ-46-5: the owner renames the trip to "Huế mùa xuân", sets the start date 15/01/2027 so day 2 reads "Ngày 2 · 16/01/2027", deletes it through the dialog, and the list is empty
    (same: the option "Cầu Rồng" is not found)
  x REQ-46-7: a guest creates the trip "Cầu Rồng", signs in with Google, and the trip is still listed, also after a reload
    (same: the option "Cầu Rồng" is not found)
  x REQ-46-3: /trips/3f2b8c1e-5d4a-4e6f-9a7b-1c2d3e4f5a6b shows "Không tìm thấy chuyến đi." with a link back to the list
    Error: expect(locator).toBeVisible() failed
    Locator: getByText('Không tìm thấy chuyến đi.', { exact: true })
    Expected: visible    Error: element(s) not found
```

Notes for step 4 (what the tests pin beyond the spec text):

- A tie in the list order ("then `id`" in the design) is tested as `id` ascending, in the in-memory repository and through `GET /trips` on PostgreSQL.
- `transferOwner` changes `ownerId` only (`updatedAt` too stays, as the port's comment says); the endpoint tests of REQ-46-7 compare `id`, `name`, `destination`, `dayCount`, `startDate` and `createdAt`.
- `TripsService` never hands a `tripId` that is not a UUID to the repository, and an error of the map provider that is not a `MapProviderError` is rethrown as it is (as `PlacesService` does).
- The web helpers follow the calendar in every time zone (the tests run them with `TZ` set to Los Angeles, Ho Chi Minh and Kiritimati); `toTripDates` refuses `"2.5"`, `""` and `"3 ngày"` as `dayCountRange`.
- The browser test of the delete does not fix where the page goes after the `204`: it opens `/trips` through the header link and expects the empty state.

## 4. Implementation (implementer subagent, source files only)

- [x] 4.1 `InMemoryTripRepository`, `DrizzleTripRepository`, `TripsTransfer`; verify the repository tests are green.
- [x] 4.2 `TripsService` and `TripsController` (ownership through `assertOwned`, malformed id as `404`, ownership before body validation on `PATCH`); verify `pnpm --filter @travel/api test` is green, including `trips.e2e.test.ts` and the existing auth tests.
- [x] 4.3 Web: `TripService`, the home page form (destination suggestions, date rules, field errors, redirect to the new trip), `/trips` (list, empty state, load error with retry), `/trips/[tripId]` (days with dates, edit, delete dialog, not found); verify `pnpm test:e2e` is green.
- [x] 4.4 Docs: `CLAUDE.md` Boundaries line on VietMap data (name, address and coordinates are stored with the `ref_id`; written terms still to be obtained); `README.md` has no feature list, so it is unchanged; verify `pnpm format` leaves no diff.
- [x] 4.5 Commit each step (`feat(trips): ...`, `docs(trips): ...`) with source files only; verify `pnpm lint && pnpm typecheck && pnpm test` is green before pushing.

## 4b. Review corrections (spec first, then stub, red, green)

- [x] 4b.1 Spec and design: `startDate` from `2000-01-01` to `2100-12-31` (REQ-46-2), default name cut to 100 characters (REQ-46-1), no new guest when the session restore fails without a "no session" answer, "Số ngày" visibility, "Ngày đi không hợp lệ."; stub: the i18n key of that text and its place in the edit form.
- [x] 4b.2 Red tests (test-writer, test files only): shared schema and api tests for the date range (`1999-12-31`, `2000-01-01`, `2100-12-31`, `2101-01-01`, `0000-01-01`, on `POST` and `PATCH`, 0 provider calls) and for the 120-character destination name; web unit test for the session rule if the code allows it; browser e2e citing REQ-46-3: a guest with a trip reloads `/trips` while `POST /auth/refresh` answers `503`, sees "Không tải được chuyến đi." and no `POST /auth/guest` is sent, then "Thử lại" with the api healthy lists the trip; browser e2e citing REQ-46-2: the edit form with start date `0001-01-01` shows "Ngày đi không hợp lệ.". Paste the red summary here.

Red summary of the corrections (vitest):

```
pnpm --filter @travel/<package> test, one package at a time (2026-12-23, stub commit 829f082b)

@travel/shared  Test Files  1 failed | 4 passed (5)     Tests  11 failed | 209 passed (220)
@travel/api     Test Files  2 failed | 22 passed (24)   Tests  16 failed | 582 passed (598)
@travel/web     Test Files  11 passed (11)              Tests  210 passed (210)
@travel/core    Test Files  2 passed (2)                Tests  60 passed (60)   (unchanged)
@travel/db      Test Files  1 passed (1)                Tests  2 passed (2)     (unchanged)
pnpm test:scripts, pnpm typecheck, pnpm spec:check (28 IDs) and eslint on the test files pass.

Every failing test is new (added by this task); every test that existed before
is green and unchanged. Failures by file (failed | passed, new tests only):
  packages/shared/src/schemas/trips.schema.test.ts    11 | 6
  apps/api/src/modules/trips/trips.service.test.ts     7 | 3
  apps/api/test/trips.e2e.test.ts                      9 | 2
  apps/web/src/core/services/auth.service.test.ts      0 | 3   (green by design)

 FAIL  src/schemas/trips.schema.test.ts > REQ-46-2 CreateTripRequestSchema field validation > REQ-46-2: the startDate 1999-12-31 (the day before the first one), outside 2000-01-01 to 2100-12-31, is refused
AssertionError: expected true to be false // Object.is equality
 (the same for 2101-01-01, 0000-01-01, 0001-01-01, 1900-01-01 and 9999-12-31)
 FAIL  src/schemas/trips.schema.test.ts > REQ-46-2 UpdateTripRequestSchema field validation > REQ-46-2: the startDate 1999-12-31, outside 2000-01-01 to 2100-12-31, is refused
AssertionError: expected true to be false // Object.is equality
 (the same for 2101-01-01, 0000-01-01, 0001-01-01, and 1999-12-31 with a valid name and dayCount)

 FAIL  src/modules/trips/trips.service.test.ts > REQ-46-1 TripsService.create default name of a long destination > REQ-46-1: a place named 120 characters "a" and no name in the body gives a name of 100 "a" and destination.name of 120 "a"
AssertionError: expected 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa…' to be 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa…' // Object.is equality
 FAIL  src/modules/trips/trips.service.test.ts > REQ-46-1 TripsService.create default name of a long destination > REQ-46-1: a place named 101 characters gives the first 100 of them, and one named 100 characters keeps them all
AssertionError: expected 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb…' to be 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb…' // Object.is equality
 FAIL  src/modules/trips/trips.service.test.ts > REQ-46-2 TripsService.update start date range > REQ-46-2: the owner sending startDate 1999-12-31 gets 400, the trip is unchanged and the map provider receives 0 calls
Error: expected the call to fail
 (the update resolves; the same for 2101-01-01, 0000-01-01, 0001-01-01, and 1999-12-31 with a name)

 FAIL  test/trips.e2e.test.ts > trips API (e2e, PostgreSQL) > REQ-46-1 default name of a destination longer than 100 characters > REQ-46-1: guest G1 posting without a name for a place the map provider names 120 characters "a" gets 201 with a name of 100 "a" and destination.name of 120 "a"
AssertionError: expected { …(7) } to deeply equal { id: StringMatching{…}, …(6) }
 (201, with a name of 120 characters)
 FAIL  test/trips.e2e.test.ts > trips API (e2e, PostgreSQL) > REQ-46-2 start date outside 2000 to 2100 > REQ-46-2: a post with startDate "1999-12-31" answers 400, the map provider receives 0 calls and G1 has no trip
AssertionError: expected 201 to be 400 // Object.is equality
 (the same for 2101-01-01 and 0001-01-01)
 FAIL  test/trips.e2e.test.ts > trips API (e2e, PostgreSQL) > REQ-46-2 start date outside 2000 to 2100 > REQ-46-2: a post with startDate "0000-01-01" answers 400, the map provider receives 0 calls and G1 has no trip
AssertionError: expected 500 to be 400 // Object.is equality
 FAIL  test/trips.e2e.test.ts > trips API (e2e, PostgreSQL) > REQ-46-2 start date outside 2000 to 2100 > REQ-46-2: a patch with { startDate: "0000-01-01" } on its own trip answers 400, the trip is unchanged and the map provider receives 0 calls
AssertionError: expected 500 to be 400 // Object.is equality
 FAIL  test/trips.e2e.test.ts > trips API (e2e, PostgreSQL) > REQ-46-2 start date outside 2000 to 2100 > REQ-46-2: a patch with { startDate: "1999-12-31" } on its own trip answers 400, the trip is unchanged and the map provider receives 0 calls
AssertionError: expected 200 to be 400 // Object.is equality
 (the same for 2101-01-01 and 0001-01-01)

Green by design (they pin behavior that is already right):
- shared: startDate 2000-01-01, 2000-02-29 and 2100-12-31 accepted and
  2100-02-29 refused on create; 2000-01-01 and 2100-12-31 accepted on update.
- api: a name in the body is kept for a place named 120 characters; PATCH and
  POST with 2000-01-01 and 2100-12-31 answer 200 and 201 (service and endpoint).
- web, auth.service.test.ts (REQ-46-3): `AuthService.restore` rejects on a 503
  and on a network error after 1 request, none to /auth/guest, and answers null
  only on 401. The defect is in `AuthContext` (the restore failure is swallowed,
  so `ensureSession` starts a guest) and in `useSessionLoad`; both are React
  code and the web vitest has no DOM, so that rule is red in browser e2e only.
```

Red summary of the corrections (Playwright):

```
pnpm test:e2e -- trips.spec.ts (2026-12-23; the api and the web start, the whole suite runs)

  3 failed
  28 passed (49.8s)   (every test that existed before)

  x REQ-46-3: a guest with the trip "Cầu Rồng" reloads /trips while POST /auth/refresh answers 503: "Không tải được chuyến đi." shows, no POST /auth/guest is sent, and "Thử lại" with the api healthy lists the trip
    Error: expect(locator).toBeVisible() failed
    Locator: getByRole('alert').filter({ hasText: 'Không tải được chuyến đi.' })
    Expected: visible    Error: element(s) not found
  x REQ-46-3: the same guest reloads the trip page while POST /auth/refresh answers 503: "Không tải được chuyến đi." shows in place of "Không tìm thấy chuyến đi.", no POST /auth/guest is sent, and "Thử lại" shows the trip
    (same: the load alert is not found)
  x REQ-46-2: "Sửa", "Ngày đi (không bắt buộc)" 01/01/0001, "Lưu" shows "Ngày đi không hợp lệ.", sends no PATCH and leaves the trip without dates
    Error: expect(locator).toBeVisible() failed
    Locator: getByText('Ngày đi không hợp lệ.', { exact: true })
    Expected: visible    Error: element(s) not found

In each, the steps before the failing `expect` pass: the reload gets the 503
of the route handler, and Chromium's date input keeps `0001-01-01` after `fill`.
```

Notes for 4b.3 (what the tests pin beyond the spec text):

- "Thử lại" after a failed restore sends `POST /auth/refresh` again (the `/trips` test waits for its `200`), and no `POST /auth/guest` is sent before or after it.
- The start date error leaves the edit form open with the typed date, marks the input `aria-invalid`, and sends no `PATCH`.
- The default name is the first 100 characters as `String.prototype.slice` counts them (tested with ASCII only); `0001-01-01`, `1900-01-01` and `9999-12-31` are refused like the dates of the scenario.
- [x] 4b.3 Green (implementer, source only); verify `pnpm lint && pnpm typecheck && pnpm test`, `pnpm spec:check` and `pnpm test:e2e`.

## 4c. Store only the place reference (owner's decision after the review of PR #51)

- [x] 4c.1 Spec, design and proposal: only the VietMap `ref_id` of a destination is stored; `name` is `null` until the person names the trip; every response reads the destination from the map provider, `destination: null` when it cannot (REQ-46-1, REQ-46-3). Restore the `CLAUDE.md` line of `main`.
- [x] 4c.2 Stub (source only): shared `TripSchema` (`name` and `destination` nullable); `trips` table without the four destination columns and with a nullable `name`, migration `0002_trips` regenerated (never released); repository record and port types; web texts "Chuyến đi chưa đặt tên" and "Chưa tải được thông tin điểm đến." with their places. Behavior of the service and pages is left for 4c.4.
- [x] 4c.3 Red tests (test-writer, test files only): change the tests that pin the old behavior and add the new scenarios of REQ-46-1 and REQ-46-3 (stored row, provider call per response, `destination: null` on failure and on an unknown reference, `name: null`), unit and browser e2e. Paste the red summary here.

Red summary of 4c.3 (vitest, 2026-12-23):

```
pnpm --filter @travel/api exec vitest run src/modules/trips test/trips.e2e.test.ts
 Test Files  2 failed | 1 passed (3)
      Tests  45 failed | 159 passed (204)

src/modules/trips/trips.service.test.ts (91 tests | 28 failed)

 FAIL  REQ-46-1 TripsService.create > REQ-46-1: guest G1 creating { destinationPlaceId: "fake-cau-rong", dayCount: 3 } gets a trip with name null and the destination of the map provider
AssertionError: expected { …(7) } to deeply equal { …(7) }
 (destination is null; the same for "user U1 creating a trip named "Đà Lạt mùa xuân"" and "a name in the body is kept as it is")
 FAIL  REQ-46-1 TripsService.create > REQ-46-1: the stored reference is the destinationPlaceId of the body, also when the map provider answers the place under another reference
AssertionError: expected 'fake-cau-rong-khac' to be 'fake-cau-rong' // Object.is equality
 FAIL  REQ-46-1 TripsService.create without a default name > REQ-46-1: a place named 1 characters "a" and no name in the body gives name null and that destination.name
AssertionError: expected null to deeply equal { name: 'a', …(2) }
 (the same for 100, 101 and 120 characters)
 FAIL  REQ-46-3 TripsService.list and get > REQ-46-3: the owner gets its trip by id
AssertionError: expected { …(7) } to deeply equal { …(7) }
 FAIL  REQ-46-3 TripsService.get and list read the destination from the map provider > REQ-46-3: get answers destination.name "Cầu Rồng" and location 16.0611, 108.2272, and the map provider receives fake-cau-rong once
AssertionError: expected undefined to be 'Cầu Rồng' // Object.is equality
 FAIL  ... > REQ-46-3: list answers the trip with destination.name "Cầu Rồng" and location 16.0611, 108.2272, and the map provider receives fake-cau-rong once
AssertionError: expected [ { …(7) } ] to deeply equal [ { …(7) } ]
 FAIL  ... > REQ-46-3: get and then list make one call each: 2 calls for 2 answers, nothing is kept between them
AssertionError: expected [] to deeply equal [ 'fake-cau-rong' ]
 FAIL  ... > REQ-46-3: a list of 2 trips asks the map provider once per trip, each with its own place reference
AssertionError: expected [ { …(7) }, { …(7) } ] to deeply equal [ { …(7) }, { …(7) } ]
 FAIL  ... > REQ-46-3: 2 trips to the same place are 2 calls for fake-cau-rong in one list
AssertionError: expected [ null, null ] to deeply equal [ { name: 'Cầu Rồng', …(2) }, …(1) ]
 FAIL  ... > REQ-46-3: the list of G1 does not look up the destination of the trip of G2
AssertionError: expected [] to deeply equal [ 'fake-cau-rong' ]
 FAIL  ... > REQ-46-3: the answer carries what the map provider returns now, not what it returned at the create
AssertionError: expected null to deeply equal { …(3) }
 FAIL  ... > REQ-46-3: the destination of an answer has name, address and location only, without the place reference
AssertionError: expected [] to deeply equal [ 'address', 'location', 'name' ]
 FAIL  REQ-46-3 TripsService.get and list while the map provider cannot return the destination > REQ-46-3: while the map provider fails, get and list resolve with the trip "Huế" of 2 days and destination null, after 1 call each
AssertionError: expected [] to deeply equal [ 'fake-cau-rong' ]
 (the same for "a stored place reference the map provider answers as unknown gives destination null on get and on list")
 FAIL  ... > REQ-46-3: in a list of 2 trips, the trip whose lookup fails has destination null and the other keeps its destination
AssertionError: expected [ { …(7) }, { …(7) } ] to deeply equal [ { …(7) }, { …(7) } ]
 FAIL  ... > REQ-46-3: the destination comes back once the map provider answers again
AssertionError: expected null to deeply equal { name: 'Cầu Rồng', …(2) }
 FAIL  REQ-46-4 TripsService.update > REQ-46-4: { name: "Huế mùa xuân" } renames only: dayCount 2, startDate 2027-01-15, destination and createdAt unchanged
AssertionError: expected { …(7) } to deeply equal { …(7) }
 (the same for "a destination in the body changes nothing of the destination" and "{ dayCount: 5 } on a trip without a name keeps name null")
 FAIL  REQ-46-4 TripsService.update > REQ-46-4: the answer of a change reads the destination from the map provider once: destination.name "Cầu Rồng" after 1 call for fake-cau-rong
AssertionError: expected undefined to be 'Cầu Rồng' // Object.is equality
 FAIL  REQ-46-4 TripsService.update > REQ-46-4: while the map provider fails, { name: "Huế mùa xuân" } still resolves with the changed trip and destination null, and the name is stored
AssertionError: expected [] to deeply equal [ 'fake-cau-rong' ]
 (the same for "a change answers destination null when the map provider answers the stored reference as unknown")
 FAIL  REQ-46-2 TripsService.update field validation > REQ-46-2: { name: "Lào Cai", dayCount: 31 } on the trip "Sa Pa" of 2 days gets 400, and the trip still reads "Sa Pa" and 2
AssertionError: expected { …(7) } to deeply equal { …(7) }
 (the 400 is right; the read after it has destination null)

test/trips.e2e.test.ts > trips API (e2e, PostgreSQL) (86 tests | 17 failed)

 FAIL  REQ-46-1 create a trip > REQ-46-1: guest G1 posting { destinationPlaceId: "fake-cau-rong", dayCount: 3 } gets 201 with name null and the destination "Cầu Rồng", and reads the same trip back
AssertionError: expected { …(7) } to deeply equal { id: StringMatching{…}, …(6) }
 (201 with destination null; the same for "user U1 posting the name "  Đà Lạt mùa xuân  "" and "REQ-46-1 no default name > ... 120 characters "a"")
 FAIL  REQ-46-1 create a trip > REQ-46-1: the stored reference is the destinationPlaceId of the body, also when the map provider answers the place under another reference
AssertionError: expected null to deeply equal { name: 'Cầu Rồng', …(2) }
 FAIL  REQ-46-2 trip field validation > REQ-46-2: a patch with { name: "Lào Cai", dayCount: 31 } on the trip "Sa Pa" of 2 days answers 400, and the trip still reads "Sa Pa" and 2
AssertionError: expected [] to deeply equal [ 'fake-cau-rong' ]
 (the 400 and its 0 calls are right; the read after it makes no call)
 FAIL  REQ-46-3 the destination is read from the map provider > REQ-46-3: GET /trips/:id and then GET /trips both hold the trip with destination.name "Cầu Rồng" and location { lat: 16.0611, lng: 108.2272 }, and the map provider received fake-cau-rong once for each answer
AssertionError: expected { …(7) } to deeply equal { …(7) }
 FAIL  ... > REQ-46-3: a list of 2 trips, to fake-cau-rong and to fake-ho-xuan-huong, asks the map provider once per trip and answers each with its own destination
AssertionError: expected { trips: [ { …(7) }, { …(7) } ] } to deeply equal { trips: [ { …(7) }, { …(7) } ] }
 FAIL  ... > REQ-46-3: 2 trips to fake-cau-rong are 2 calls in one list, and the trip of G2 is not looked up for G1
AssertionError: expected [ null, null ] to deeply equal [ { name: 'Cầu Rồng', …(2) }, …(1) ]
 FAIL  REQ-46-3 reading while the map provider cannot return the destination > REQ-46-3: while the map provider fails, GET /trips/:id and GET /trips answer 200 with the trip "Huế" of 2 days and destination null
AssertionError: expected [] to deeply equal [ 'fake-cau-rong' ]
 (200 with destination null is right already; the provider was never asked. The same for "a trip whose stored place reference the map provider answers as unknown")
 FAIL  ... > REQ-46-3: in a list of 2 trips, the one whose lookup fails has destination null and the other keeps "Cầu Rồng"
AssertionError: expected { trips: [ { …(7) }, { …(7) } ] } to deeply equal { trips: [ { …(7) }, { …(7) } ] }
 FAIL  ... > REQ-46-3: the destination comes back with the next answer once the map provider answers again, and the trip can be deleted while it fails
AssertionError: expected null to deeply equal { name: 'Cầu Rồng', …(2) }
 FAIL  REQ-46-4 change an own trip > REQ-46-4: { name: "Huế mùa xuân" } on the trip "Huế" (2 days, from 2027-01-15) answers 200 with only the name changed
AssertionError: expected { …(7) } to deeply equal { …(7) }
 FAIL  REQ-46-4 change an own trip > REQ-46-4: the answer of a patch reads the destination from the map provider once, for fake-cau-rong
AssertionError: expected null to deeply equal { name: 'Cầu Rồng', …(2) }
 FAIL  REQ-46-4 change an own trip > REQ-46-4: while the map provider fails, { name: "Huế mùa xuân" } answers 200 with the new name and destination null, and the name is stored
AssertionError: expected [] to deeply equal [ 'fake-cau-rong' ]
 FAIL  REQ-46-7 trips of a guest follow the sign-in > REQ-46-7: guest G1 with the trip "Đà Nẵng 3 ngày" signing in to the new account g-200 still lists that trip, with the same id
AssertionError: expected [ null ] to deeply equal [ { name: 'Cầu Rồng', …(2) } ]
 FAIL  REQ-46-7 trips of a guest follow the sign-in > REQ-46-7: guest G2 with "Đà Lạt" and "Sa Pa" signing in to g-100, whose user U1 owns "Huế", gives U1 the 3 trips with the ids unchanged
AssertionError: expected [ null, null, null ] to deeply equal [ { name: 'Cầu Rồng', …(2) }, …(2) ]

Green by design (they pin what the stub of 4c.2 already does right):
- api, storage: the row and the record hold exactly id, owner, name (null),
  destinationRefId, dayCount, startDate, createdAt, updatedAt; the `trips`
  table has exactly those 8 columns; after post, read, list and rename no
  stored value of any table is "Cầu Rồng", its address, 16.0611 or 108.2272;
  name null without a name in the body, listed as null, kept by a patch of
  dayCount; in-memory repository (3 new tests, the whole file passes).
- api, provider calls: 0 calls on every 400, 401 and 404 answer and on an
  empty list; 1 call on POST; a trip is deletable while the provider fails.
- shared (112 passed): `TripSchema` accepts `name: null` and
  `destination: null`, refuses them absent; the list keeps such a trip.
- web vitest (32 passed): `TripService` hands on `name: null` and
  `destination: null` unchanged (it has no rule of its own).
Full suites: api 45 failed | 596 passed (only the two trips files), web 213
passed, shared 231 passed.
```

Red summary of 4c.3 (Playwright):

```
pnpm test:e2e -- test/e2e/trips.spec.ts (2026-12-23; the api and the web start, the whole suite runs)

  8 failed
  26 passed (58.2s)

  x REQ-46-1 REQ-46-3: a person without an account picks "Cầu Rồng", types 3 days, lands on the page of an unnamed trip headed "Cầu Rồng" with "Ngày 1" to "Ngày 3", and /trips lists the trip under "Cầu Rồng"
    Error: expect(locator).toBeVisible() failed
    Locator: getByRole('heading', { name: 'Cầu Rồng', exact: true, level: 1 })
    Expected: visible    Error: element(s) not found
  x REQ-46-4 REQ-46-5: the owner names the trip "Huế mùa xuân" (the heading is the new name and the destination line still reads "Cầu Rồng · Phường Hải Châu, Thành phố Đà Nẵng"), sets the start date 15/01/2027 ..., deletes it through the dialog, and the list is empty
    (same: the heading "Cầu Rồng" of the unnamed trip is not found)
  x REQ-46-7: a guest creates an unnamed trip to "Cầu Rồng", signs in with Google, and the trip is still listed under its destination "Cầu Rồng", also after a reload
    (same)
  x REQ-46-3: a guest with the trip "Cầu Rồng" reloads /trips while POST /auth/refresh answers 503 ...
    (same)
  x REQ-46-3: the same guest reloads the trip page while POST /auth/refresh answers 503 ...
    (same)
  x REQ-46-2: "Sửa", "Ngày đi (không bắt buộc)" 01/01/0001, "Lưu" shows "Ngày đi không hợp lệ." ...
    (same)
  x REQ-46-4: in the edit form of an unnamed trip, "Tên chuyến đi" is empty; changing only "Số ngày" to 5 saves { dayCount: 5 } without a name error, and the heading stays "Cầu Rồng"
    Error: expect(locator).toHaveText(expected) failed
    Locator: getByRole('heading', { level: 2 })
    (3 day headings, 5 expected: the empty name is refused and nothing is saved)
  x REQ-46-4: emptying "Tên chuyến đi" of the trip named "Huế mùa xuân" shows "Nhập tên chuyến đi (tối đa 100 ký tự)." and sends no PATCH; in the list the named trip shows "Cầu Rồng" under its name
    Error: expect(locator).toHaveCount(expected) failed
    Locator: getByRole('listitem').filter({ has: getByRole('link', { name: 'Huế mùa xuân', exact: true }) }).getByText('Cầu Rồng', { exact: true })
    Expected: 1    Received: 0
    (the name error and the 0 PATCH before it pass)

Green by design:
  ok REQ-46-3: when GET /trips/<id> answers the trip with destination null and name null, the page is headed "Chuyến đi chưa đặt tên" and shows "Chưa tải được thông tin điểm đến." with its 3 days, and the list names it "Chuyến đi chưa đặt tên"
     (the shells of 4c.2 already show both texts; a route handler answers the read and the list)
```

Notes for 4c.4 (what the tests pin beyond the spec text):

- `POST` stores the `destinationPlaceId` of the body, not the `placeId` of the place the provider returns, and answers with the destination of that one call (1 call per `POST`).
- One `getPlace` per trip per answer on `GET /trips/:id`, `GET /trips` and `PATCH` (2 trips to the same place are 2 calls; nothing is kept between answers); 0 calls on a `400`, `401`, `404` and an empty list; `DELETE` makes none.
- In a list, only the trip whose lookup fails (a `MapProviderError`) or is unknown (`null`) has `destination: null`; the others keep theirs. An error that is not a `MapProviderError` while reading is not pinned.
- The destination of an answer is `{ name, address, location }` as the provider returns it at that moment, without the place reference.
- Web: the edit form of an unnamed trip opens with an empty "Tên chuyến đi" and sends only the changed fields (`{ dayCount: 5 }`); in the list an unnamed trip shows "Cầu Rồng" once (its title) and a named trip shows it under its name.
- [ ] 4c.4 Green (implementer, source only); verify `pnpm lint && pnpm typecheck && pnpm test`, `pnpm spec:check` and `pnpm test:e2e`.

## 5. Review and gates

- [x] 5.1 Manual check on the worktree with the real VietMap provider (2026-12-23, headless Chromium): on `/`, typing "đà nẵng" lists 5 VietMap suggestions (first "Thành phố Đà Nẵng"); with "Ngày đi" 15/01/2027 and "Ngày về" 17/01/2027 the form shows "3 ngày"; "Bắt đầu lên kế hoạch" opens the trip page with "Ngày 1 · 15/01/2027" to "Ngày 3 · 17/01/2027"; a reload keeps the guest and the trip; `/trips` lists it; the browser sends nothing to VietMap; `/docs` lists the five endpoints with Bearer auth. Edit, delete and the Google sign-in were not repeated by hand: the browser e2e covers them with the fake provider. Seen: a city as destination shows its name twice ("Thành phố Đà Nẵng · Thành phố Đà Nẵng"), because VietMap returns the same text as name and address.
- [x] 5.2 Run the `reviewer` subagent on the branch and fix every blocking finding (spec first when behavior changes).
- [x] 5.3 Run `pnpm spec:check` and `pnpm test:e2e` (2026-12-23: 28 IDs cited, 31 browser e2e passed). No mutation run: the owner is removing mutation testing from the project (branch `chore/remove-mutation-testing`). The last run, on the code before the review corrections, scored 84.81% for `apps/api`.
- [ ] 5.4 Open the PR with `.github/pull_request_template.md`, `Closes #46`, labels `type: feature`, `priority: p1 high`, `status: in review` (issue #46 to `status: in review` too); add `claude-review` and answer or fix every comment; verify CI is green.
- [ ] 5.5 Archive with `/openspec-archive-change add-trips` before the merge.
