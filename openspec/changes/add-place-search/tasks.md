## 1. Spec

- [x] 1.1 Commit the approved proposal, design, delta spec and tasks (`docs(places): switch the place search proposal to VietMap`); verify `pnpm exec openspec validate add-place-search --strict` passes (`pnpm spec:check` stays red until the tests of 3.1 cite the IDs). Issue #11 is already `status: in progress`.

## 2. Stub commit (source files only)

- [x] 2.1 `packages/shared/src/schemas/places.schema.ts` (exported from `index.ts`): `PlaceAutocompleteQuerySchema` (`q` trimmed 2-100, `lat`/`lng` coerced numbers in range), `PlaceSuggestionSchema`, `PlaceAutocompleteResponseSchema`, `PlaceDetailsParamsSchema` (`placeId` `^[A-Za-z0-9_:-]{1,512}$`), `PlaceResponseSchema`, `PlaceErrorCodeSchema` (`PLACE_NOT_FOUND`, `MAP_PROVIDER_UNAVAILABLE`), `PlaceErrorResponseSchema`, and the constants `PLACE_QUERY_MIN_LENGTH` (2), `PLACE_QUERY_MAX_LENGTH` (100), `PLACE_ID_MAX_LENGTH` (512), `PLACE_SUGGESTION_LIMIT` (5); verify `pnpm --filter @travel/shared build`.
- [x] 2.2 `apps/api/src/providers/map`: port change in `map-provider.interface.ts` (`autocompletePlaces({ query, near })`, `PlaceSuggestion`, `MapProviderError`); `fake-places.ts` with the seed list (including `fake-cau-rong` and `fake-cafe-da-lat-mong-mo` exactly as in the spec, and at least 7 places whose names contain "Đà Nẵng"); `FakeMapProvider.autocompletePlaces` and `VietmapMapProvider` (constructor: api key, `fetch`) with bodies that throw `not implemented` (`distanceMatrix` and `getRoute` of the VietMap adapter keep throwing until PBI-17, PBI-18); `MapProviderModule` factory signature reading `MAP_PROVIDER`; verify `pnpm --filter @travel/api typecheck`.
- [x] 2.3 `apps/api`: `MAP_PROVIDER` in `env.schema.ts` (declared, start-up rules not yet enforced) and `.env.example` (commented explanation, `fake` default); `src/modules/places/` with `PlacesModule`, `PlacesController` (`GET /places/autocomplete`, `GET /places/:placeId`, `AccessTokenGuard`, Swagger decorators, Zod DTOs in `places.dto.ts`), `PlacesService` and `placeError()` throwing `not implemented`; register in `AppModule`; verify `pnpm --filter @travel/api typecheck` and that the existing health and auth tests still pass.
- [x] 2.4 `apps/web` UI contract: `pnpm --filter @travel/web ui:add command` (the unused `popover` first added with it was removed; verify `pnpm install` respects the 21-day release age without exclusions); `ENDPOINT.places`; `PlaceService` with `autocomplete()` and `getPlace()` throwing `not implemented`; `PlaceSearch` shell (combobox "Tìm địa điểm", listbox, alert, "Thử lại" button), `SelectedPlace` region shell, both placed on `/map` above `TravelMap`; `TravelMap` takes an optional selected place and renders its marker shell (`img` named by the place name); `places.*` keys from the design table in `messages/vi` and `messages/en`; verify `pnpm --filter @travel/web typecheck` and `pnpm --filter @travel/web test` (messages parity test).
- [x] 2.5 Commit (`feat(places): stub place search API, adapters and UI contract`) with source files only; check `git diff --cached --stat`; verify `pnpm lint && pnpm typecheck` pass.

## 3. Red tests (test-writer subagent, test files only)

- [x] 3.1 Write tests citing REQ-11-1..REQ-11-7: shared schema tests (boundaries 1/2/100/101 characters, `lat` 90 / 90.0001, `lng` -180 / -180.0001, non-numeric `lat`, `placeId` 512/513, `:` accepted, `$` refused); `fake-map.provider.test.ts` updated to the new port (the old `searchPlaces` cases move to `autocompletePlaces`); `vietmap-map.provider.test.ts` with a stubbed `fetch` (exact URL and the exact parameter set of REQ-11-7 for both calls, mapping of the docs' JSON samples, items with empty `ref_id` or `name` skipped, `name` falling back to `address`, place `400` / `404` / non-numeric `lat` to `null`, `500` / `423` / `401` / non-JSON / non-array / thrown `fetch` to `MapProviderError`, abort at 5000 ms and success at 4999 ms with fake timers, no key and no provider text in the error); `map-provider.module.test.ts` and `env.schema.test.ts` for REQ-11-6; `places.service.test.ts` (limit 5, error mapping, body of `PLACE_NOT_FOUND` and `MAP_PROVIDER_UNAVAILABLE`); `apps/api/test/places.e2e.test.ts` booting `AppModule` through `setupApp()` for REQ-11-1..REQ-11-5 (guest token, 400 cases with 0 provider calls, 401 cases, 404, 502 with an overridden failing provider, 0 calls to `maps.vietmap.vn` with the default provider); web `place.service.test.ts`. Verify every new test fails at an assertion or at `not implemented`, and paste the red vitest summary below.
- [x] 3.2 Browser e2e `apps/web/test/e2e/place-search.spec.ts` (REQ-11-1, REQ-11-3, REQ-11-4) with `test`/`expect` from `support/fixtures.ts`: happy path (a person who is not signed in opens `/map`, type "cầu" in the combobox "Tìm địa điểm", pick the option "Cầu Rồng", the region "Địa điểm đã chọn" shows "Cầu Rồng" and "Phường Hải Châu, Thành phố Đà Nẵng", and the map region holds an image named "Cầu Rồng"); failure (the `/places/autocomplete` call is fulfilled with `502 MAP_PROVIDER_UNAVAILABLE` by `page.route`, the alert "Không tải được địa điểm. Vui lòng thử lại." shows, then after `page.unroute` the "Thử lại" button brings the option "Cầu Rồng"). Verify both fail at an assertion and paste the red Playwright summary below.
- [x] 3.3 Commit (`test(places): REQ-11-1..REQ-11-7 failing tests`) with test files and this `tasks.md` only; do not push.

Red summary (vitest):

```
pnpm test (2026-12-22, stub commit 66a5f91f)

@travel/api     Test Files  7 failed | 14 passed (21)    Tests  106 failed | 327 passed (433)
@travel/web     Test Files  1 failed | 8 passed (9)      Tests  9 failed | 108 passed (117)
@travel/shared  Test Files  4 passed (4)                 Tests  119 passed (119)
@travel/core    Test Files  2 passed (2)                 Tests  60 passed (60)   (unchanged)
@travel/db      Test Files  1 passed (1)                 Tests  2 passed (2)     (unchanged)

Per file of this change (failed | passed):
  apps/api/src/providers/map/vietmap-map.provider.test.ts   38 | 1
  apps/api/test/places.e2e.test.ts                          34 | 21
  apps/api/src/modules/places/places.service.test.ts        14 | 0
  apps/api/src/providers/map/fake-map.provider.test.ts       9 | 7
  apps/api/src/config/env.schema.test.ts                     5 | 65
  apps/api/src/providers/map/map-provider.module.test.ts     4 | 1
  apps/api/src/modules/places/place-errors.test.ts           2 | 0
  apps/web/src/shared/services/place.service.test.ts         9 | 0
  packages/shared/src/schemas/places.schema.test.ts          0 | 64

Every failure is an assertion or the `not implemented` throw (no import, type
or syntax error; `pnpm lint` and `pnpm typecheck` pass). Representative lines:

 FAIL  src/providers/map/vietmap-map.provider.test.ts > REQ-11-7 VietmapMapProvider.autocompletePlaces request and mapping > REQ-11-7: sends one GET to autocomplete/v4 with exactly apikey, text, focus and display_type=1
Error: not implemented
 ❯ VietmapMapProvider.autocompletePlaces src/providers/map/vietmap-map.provider.ts:32:11
 FAIL  src/providers/map/vietmap-map.provider.test.ts > REQ-11-4 VietmapMapProvider timeout of 5000 ms > REQ-11-4: an autocomplete call without an answer is aborted at 5000 ms, not at 4999 ms, and rejects with a MapProviderError
Error: not implemented
 FAIL  src/providers/map/fake-map.provider.test.ts > REQ-11-1 FakeMapProvider.autocompletePlaces > REQ-11-1: finds places by case-insensitive name
Error: not implemented
 ❯ FakeMapProvider.autocompletePlaces src/providers/map/fake-map.provider.ts:32:11
 FAIL  src/providers/map/map-provider.module.test.ts > REQ-11-6 createMapProvider > REQ-11-6: `vietmap` with a key gives the VietMap adapter, which calls VietMap with that key (REQ-11-7)
AssertionError: expected FakeMapProvider{ places: [ …(13) ] } to be an instance of VietmapMapProvider
 FAIL  src/providers/map/map-provider.module.test.ts > REQ-11-6 createMapProvider > REQ-11-6: `vietmap` with VIETMAP_API_KEY unset gives no provider: an error naming VIETMAP_API_KEY
AssertionError: expected [Function] to throw an error
 FAIL  src/config/env.schema.test.ts > validateEnv > REQ-11-6 map provider selection > REQ-11-6: refuses production with MAP_PROVIDER unset and names MAP_PROVIDER
AssertionError: expected 'no error' to match /^Invalid environment variables: /
 FAIL  src/config/env.schema.test.ts > validateEnv > REQ-11-6 map provider selection > REQ-11-6: refuses MAP_PROVIDER=vietmap with VIETMAP_API_KEY unset and names VIETMAP_API_KEY
AssertionError: expected 'no error' to match /^Invalid environment variables: /
 FAIL  src/modules/places/place-errors.test.ts > REQ-11-3 place not found response > REQ-11-3: PLACE_NOT_FOUND is a 404 with message "Place not found"
Error: not implemented
 FAIL  src/modules/places/places.service.test.ts > REQ-11-1 PlacesService.autocomplete > REQ-11-1: 6 suggestions of the provider are answered as its first 5, in its order
Error: not implemented
 FAIL  src/modules/places/places.service.test.ts > REQ-11-4 PlacesService when the map provider fails > REQ-11-4: a MapProviderError of autocomplete is 502 MAP_PROVIDER_UNAVAILABLE "Map provider unavailable"
AssertionError: expected Error: not implemented to be an instance of HttpException
 FAIL  test/places.e2e.test.ts > places API (e2e) > REQ-11-1 place suggestions while typing > REQ-11-1: "cà phê Đà Lạt" near 11.9404, 108.4583 answers 200 with the one café, without a location
AssertionError: expected 500 to be 200 // Object.is equality
 FAIL  test/places.e2e.test.ts > places API (e2e) > REQ-11-3 place details with coordinates > REQ-11-3: GET /places/fake-unknown-place answers 404 PLACE_NOT_FOUND "Place not found"
AssertionError: expected 500 to be 404 // Object.is equality
 FAIL  test/places.e2e.test.ts > places API (e2e) > REQ-11-4 map provider failure > REQ-11-4: VietMap answering autocomplete with HTTP 500 is 502 { statusCode, code, message }
AssertionError: expected 500 to be 502 // Object.is equality
 FAIL  test/places.e2e.test.ts > places API (e2e) > REQ-11-5 place endpoints need an access token > REQ-11-5: a guest and a user signed in with Google both get 200 for GET /places/fake-cau-rong
AssertionError: expected [ 500, 500 ] to deeply equal [ 200, 200 ]
 FAIL  test/places.e2e.test.ts > places API (e2e) > REQ-11-6 map provider selection > REQ-11-6: with MAP_PROVIDER=vietmap and VIETMAP_API_KEY, the search goes to VietMap with that key (REQ-11-7)
AssertionError: expected 500 to be 200 // Object.is equality
 FAIL  src/shared/services/place.service.test.ts > REQ-11-1 PlaceService.autocomplete > REQ-11-1: gets /places/autocomplete with q, lat and lng as the signed-in guest, and resolves to the suggestions
Error: not implemented
 FAIL  src/shared/services/place.service.test.ts > REQ-11-3 PlaceService.getPlace > REQ-11-3: rejects with the 404 PLACE_NOT_FOUND answer of the api
AssertionError: expected Error: not implemented to be an instance of AxiosError

Green by design (the stub already holds the real code they test):
- places.schema.test.ts, 64 tests: the Zod schemas and constants are real in the
  stub (blank `lat=` / `lng=` refused included).
- places.e2e.test.ts, 21 tests: the 19 `400` cases of REQ-11-2 with 0 provider
  calls (ZodValidationPipe with the real DTOs) and 2 `401` cases of REQ-11-5
  with 0 provider calls (the real AccessTokenGuard). Their accepting twins
  (2 and 100 characters, lat 90 / lng -180, 512 characters, 200 with a token,
  200 at 10:14:59) are red.
- env.schema.test.ts, 12 of the 17 REQ-11-6 tests: the default `fake`, the
  accepted combinations and the unknown values (`google`, `""`, ...) are
  already decided by the `z.enum` of the stub. Red: `vietmap` without a key (3)
  and `fake` in production (2). The 9 older tests with exact-object
  expectations now hold `MAP_PROVIDER`, and the 2 tests that accept production
  now set `MAP_PROVIDER=vietmap` with a key, as REQ-11-6 will require.
- fake-map.provider.test.ts, 2 new REQ-11-3 tests (`getPlace` is real) next to
  the 5 older ones; map-provider.module.test.ts, 1 (`fake` gives the fake
  provider); vietmap-map.provider.test.ts, 1 (the URL and timeout constants).
```

Red summary (Playwright):

```
pnpm test:e2e (2026-12-22, stub commit 66a5f91f): 2 failed, 13 passed (38.4s)
The 13 passed are the existing auth.spec.ts (8) and map.spec.ts (5) tests.

  ✘  [chromium] › test/e2e/place-search.spec.ts:74:3 › REQ-11-1 REQ-11-3 REQ-11-4 searching a place on the map › REQ-11-1 REQ-11-3: a person who is not signed in types "cầu", picks "Cầu Rồng", and sees it in the panel and on the map
    Error: expect(locator).toBeVisible() failed
    Locator: getByRole('option', { name: 'Cầu Rồng', exact: true })
    Expected: visible
    Error: element(s) not found
        at test/e2e/place-search.spec.ts:87:39

  ✘  [chromium] › test/e2e/place-search.spec.ts:113:3 › REQ-11-1 REQ-11-3 REQ-11-4 searching a place on the map › REQ-11-4: when the search answers 502 MAP_PROVIDER_UNAVAILABLE the load alert shows, and "Thử lại" brings the option "Cầu Rồng"
    Error: expect(locator).toBeVisible() failed
    Locator: getByRole('alert').filter({ hasText: 'Không tải được địa điểm. Vui lòng thử lại.' })
    Expected: visible
    Error: element(s) not found
        at test/e2e/place-search.spec.ts:141:35
```

## 4. Implementation (implementer subagent, source files only)

- [x] 4.1 `FakeMapProvider.autocompletePlaces` / `getPlace`, `MAP_PROVIDER` start-up rules in `env.schema.ts`, `MapProviderModule` factory; verify `fake-map.provider.test.ts`, `map-provider.module.test.ts` and `env.schema.test.ts` are green.
- [x] 4.2 `VietmapMapProvider` (`fetch`, `AbortSignal.timeout(5000)`, parameter sets, field and status mapping); verify `vietmap-map.provider.test.ts` is green.
- [x] 4.3 `PlacesService`, `placeError()`, `PlacesController`; verify `pnpm --filter @travel/api test` is green, including `places.e2e.test.ts`, and that `/docs` lists both endpoints with Bearer auth.
- [x] 4.4 Web: `PlaceService`, `PlaceSearch` (guest session started through `AuthContext` before the first request when nobody is signed in, 300 ms wait, older request cancelled, retry), `SelectedPlace`, `TravelMap` place marker and `flyTo` zoom 16 (a picked place wins over a later position answer); verify `pnpm --filter @travel/web test` and `pnpm test:e2e` are green, the five `map.spec.ts` tests of REQ-41 included.
- [x] 4.5 Docs: `CLAUDE.md` Boundaries line, `README.md` and `.claude/rules/api.md` name `MAP_PROVIDER=vietmap` as the switch; verify `pnpm format` leaves no diff.
- [x] 4.6 Commit each step (`feat(places): ...`, `docs(places): ...`) with source files only; verify `pnpm lint && pnpm typecheck && pnpm test` is green before pushing.

## 4b. Review corrections (spec first, then red, then green)

- [x] 4b.1 Spec: REQ-11-6 whitespace key, REQ-11-7 place with neither name nor street address; the picked-place rule moves to the change `keep-picked-place-in-view`; commit (`docs(places): keep the position out of place search and record the picked-place rule`).
- [x] 4b.2 Red tests (test-writer, test files only): browser e2e in `place-search.spec.ts` citing REQ-41-7 (position granted in Ha Noi `21.0285, 105.8542`, then typing "cầu": the `/places/autocomplete` request carries `lat` `16` and `lng` `106` and 0 api requests contain `21.0285` or `105.8542`; after picking "Cầu Rồng" and typing "bảo tàng" the request carries `lat` `16.0611` and `lng` `108.2272`; after a drag of the map without a position the request carries a centre other than `16`, `106`); `env.schema.test.ts` for the 3-space key; `vietmap-map.provider.test.ts` for the place with neither name nor address. Paste the red summaries below and commit (`test(places): REQ-41-5, REQ-41-7 and adapter corrections failing tests`).
- [x] 4b.3 Green (implementer, source only): `TravelMap` reports its centre only for moves made by the person, `MapExplorer` sends the picked place, that centre or the overview centre; the env rule trims the key; the adapter falls back to `display`; README and code comments about the position stay true. Verify `pnpm lint && pnpm typecheck && pnpm test` and `pnpm test:e2e` are green.

Red summary (4b.2):

```
vitest (pnpm --filter @travel/api exec vitest run src/config/env.schema.test.ts src/providers/map)
 Test Files  3 failed | 1 passed (4)
      Tests  4 failed | 130 passed (134)

 FAIL src/config/env.schema.test.ts > validateEnv > REQ-11-6 map provider selection
  x REQ-11-6: refuses MAP_PROVIDER=vietmap with VIETMAP_API_KEY "   " (3 spaces) and names VIETMAP_API_KEY
  x REQ-11-6: refuses MAP_PROVIDER=vietmap with VIETMAP_API_KEY " " (1 space) and names VIETMAP_API_KEY
    AssertionError: expected 'no error' to match /^Invalid environment variables: /   (env.schema.test.ts:453)
 FAIL src/providers/map/map-provider.module.test.ts > REQ-11-6 createMapProvider
  x REQ-11-6: `vietmap` with VIETMAP_API_KEY "   " (3 spaces) gives no provider: an error naming VIETMAP_API_KEY
    AssertionError: expected [Function] to throw an error   (map-provider.module.test.ts:105)
 FAIL src/providers/map/vietmap-map.provider.test.ts > REQ-11-7 VietmapMapProvider.getPlace request and mapping
  x REQ-11-7: a place with neither a name nor a street address ("" and "") is named by its display text
    AssertionError: expected { placeId: 'auto:ward-hai-chau', ...(3) } to deeply equal { ... }
    -   "name": "Phường Hải Châu,Thành Phố Đà Nẵng",
    +   "name": "",                                   (vietmap-map.provider.test.ts:395)

Playwright (pnpm test:e2e): 3 failed, 16 passed (1.2m); test/e2e/place-search.spec.ts
  x REQ-41-7: with the map moved to 21.0285, 105.8542, typing "cầu" searches near 16, 106 and 0 api requests hold the position
    Error: expect(received).toEqual(expected) // deep equality   (place-search.spec.ts:348)
    -   "lat": 16,        +   "lat": 21.0285,
    -   "lng": 106,       +   "lng": 105.8542,
  x REQ-41-7: after picking "Cầu Rồng", typing "bảo tàng" searches near the picked place, 16.0611, 108.2272
    Error: expect(received).toEqual(expected) // deep equality   (place-search.spec.ts:384)
    -   "lat": 16.0611,   +   "lat": 16,
    -   "lng": 108.2272,  +   "lng": 106,
    Red today: the text is typed as soon as the place is shown, and the page
    learns a new centre only when the camera flight ends, so the search still
    carries the overview centre.
  x REQ-41-5 (change keep-picked-place-in-view, its task 3.1): see that change.

Green by design (guards a rule that already holds):
  ok REQ-41-7: without a position, after the person drags the map, typing "cầu" searches near the new map centre, not 16, 106
The 16 passed are this one, the 2 older tests of place-search.spec.ts, the 5 of
map.spec.ts and the 8 of auth.spec.ts.
```

## 4c. Position privacy radius (spec first, then stub, red, green)

- [x] 4c.1 Design: a hand move whose centre is less than 5000 m from the person's known position is not used as the search centre (REQ-41-7); commit with the stub `isInsidePositionPrivacyRadius(center, position)` and `POSITION_PRIVACY_RADIUS_METERS` (5000) in `apps/web/src/config/map.ts`, body throwing `not implemented`.
- [x] 4c.2 Red tests (test-writer, test files only), citing REQ-41-7: unit tests in `apps/web/src/config/map.test.ts` for the helper (same point inside; centres 4990 m north, south, east and west of `21.0285, 105.8542` inside and 5010 m outside, a 10 m margin so the test does not depend on the distance formula); browser e2e in `place-search.spec.ts`: position granted in Ha Noi, the map has moved to it, the person zooms the map with the keyboard or the wheel without moving it away, then types "cầu": the request carries `lat` `16` and `lng` `106` and 0 api requests contain `21.02` or `105.85`. Paste the red summaries below and commit.
- [x] 4c.3 Green (implementer, source only): the helper, and `TravelMap` not reporting a hand move inside the radius when a position is known. Verify `pnpm lint && pnpm typecheck && pnpm test` and `pnpm test:e2e` are green.

Red summary (4c.2):

```
vitest: pnpm --filter @travel/web test
 Test Files  1 failed | 8 passed (9)
      Tests  13 failed | 118 passed (131)
 src/config/map.test.ts > REQ-41-7 a map centre near the position is not a search centre
 (each fails with `Error: not implemented` at isInsidePositionPrivacyRadius, src/config/map.ts:85)
 x REQ-41-7: the position itself (21.0285, 105.8542) is inside the radius
 x REQ-41-7: a centre 1 m north of 21.0285, 105.8542 is inside the radius
 x REQ-41-7: a centre 4990 m north of 21.0285, 105.8542 is inside the radius
 x REQ-41-7: a centre 4990 m south of 21.0285, 105.8542 is inside the radius
 x REQ-41-7: a centre 4990 m east of 21.0285, 105.8542 is inside the radius
 x REQ-41-7: a centre 4990 m west of 21.0285, 105.8542 is inside the radius
 x REQ-41-7: a centre 5010 m north of 21.0285, 105.8542 is outside the radius
 x REQ-41-7: a centre 5010 m south of 21.0285, 105.8542 is outside the radius
 x REQ-41-7: a centre 5010 m east of 21.0285, 105.8542 is outside the radius
 x REQ-41-7: a centre 5010 m west of 21.0285, 105.8542 is outside the radius
 x REQ-41-7: a centre in Da Nang (16.0611, 108.2272) is outside the radius of Ha Noi
 x REQ-41-7: the overview centre (16, 106) is outside the radius of Ha Noi
 x REQ-41-7: 4990 m east is inside and 5010 m east is outside at the latitude of Ca Mau (9.1769, 105.1524) too
 Green by design: REQ-41-7: the privacy radius is 5000 m (the constant is in the stub).
 The tests stand 10 m on each side of the limit (4990 m, 5010 m), not at 4999/5000/5001 m, so
 they hold for haversine or equirectangular distance and for either usual Earth radius.

Playwright: whole e2e suite, 1 failed, 19 passed (40.3s)
 x test/e2e/place-search.spec.ts:380 REQ-41-7 a place search never sends the position of the
   person > position allowed in Ha Noi > REQ-41-7: with the map moved to 21.0285, 105.8542 and
   then zoomed in with the + key, typing "cầu" searches near 16, 106 and 0 api requests hold
   21.02 or 105.85
   place-search.spec.ts:427 expect(nearOf(search)).toEqual(OVERVIEW_CENTRE)
   Expected { lat: 16, lng: 106 }
   Received { lat: 21.028500000000008, lng: 105.85419999999999 }
 Gesture: a click on the map beside the marker (keyboard focus), then the + key. A probe showed
 that `+`, `=` and a click followed by `=` each end in a move that carries the key event, and
 that one `mouse.wheel` call at the centre reports no hand move in today's code (the search
 kept 16, 106), so the wheel is not used.
```

## 5. Review and gates

- [x] 5.1 Manual check with the real provider (the user sets `MAP_PROVIDER=vietmap` and the services key in their local api env file): on `/map`, typing "cà phê Đà Lạt" lists VietMap places with 2-level addresses, picking one flies the map and pins a marker; typing "quận 5" still finds places; the browser network tab shows calls only to the api and to VietMap tiles, none to `maps.vietmap.vn/api/autocomplete` or `/api/place`. Record in `design.md`: the HTTP status and body shape of Place v4 for a made-up `refid` (correct the spec first if it is not `400`, `404` or a `200` without coordinates), and whether the same query sent twice with two different `focus` values returns the same `ref_id` for the same place.
- [x] 5.2 Bundle check: after `pnpm --filter @travel/web build`, searching `apps/web/.next` for `api/autocomplete/v4`, `api/place/v4` and `VIETMAP_API_KEY` finds 0 matches.
- [x] 5.3 Run the `reviewer` subagent on the branch and fix every blocking finding.
- [x] 5.4 Run `pnpm spec:check`, `pnpm test:e2e` and `pnpm test:mutation` for `packages/shared` and `apps/api`; verify every mutation score is at least 70%.
- [ ] 5.5 Open the PR with `.github/pull_request_template.md`, `Closes #11`, labels `type: feature`, `priority: p1 high`, `status: in review` (issue #11 to `status: in review` too); add `claude-review` and answer or fix every comment; verify CI is green.

## Workflow follow-up

- Run `/openspec-archive-change add-place-search`; verify `openspec/specs/places/spec.md` holds REQ-11-1..REQ-11-7 and `pnpm spec:check` passes.
