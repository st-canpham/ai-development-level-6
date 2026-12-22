## 1. Spec

- [x] 1.1 Commit the approved proposal, design, delta spec and tasks (`docs(map): propose the switch to VietMap`); verify `pnpm exec openspec validate switch-map-to-vietmap --strict` passes. Move issue #41 to `status: in progress`.

## 2. Stub commit (source files only)

- [x] 2.1 `apps/web/src/config/environment.ts`: add `vietmapTilemapKey` from `NEXT_PUBLIC_VIETMAP_TILEMAP_KEY` (`googleMapsKey` stays until task 4.3, because two test files still mock it). `apps/web/src/config/map.ts`: `VIETMAP_STYLE_URL` (`https://maps.vietmap.vn/maps/styles/tm/style.json`), the Vietnam overview and Vietnam box constants (replacing the Da Nang `DEFAULT_MAP_CENTER` and `DEFAULT_MAP_ZOOM`), `vietmapStyleUrl(key: string): string | null`, `initialMapViewState()` and `userMapViewState(position)` with bodies that throw `not implemented`. `apps/web/src/app/map/_components/map-load-status.ts`: `MapLoadStatus` (`loading` | `ready` | `failed`), `MapLoadEvent` (`load` | `error`) and `nextMapLoadStatus(status, event)` throwing `not implemented`. `apps/web/src/app/map/_components/user-position.ts`: `requestUserPosition(geolocation: Geolocation | undefined): Promise<LatLng | null>` throwing `not implemented`. Verify `pnpm --filter @travel/web typecheck`.
- [x] 2.2 UI contract: `TravelMap.tsx` becomes a shell without the Google imports: the `missingKey` notice when `environment.vietmapTilemapKey` is empty after trimming, otherwise a region (`role="region"`, `aria-label` from `map.regionLabel`, `aria-busy="true"`, same size classes as today) with no map inside, no position request and no call to the five helpers. `messages/vi/map.json` and `messages/en/map.json`: new `regionLabel` (`Bản đồ` / `Map`), new `userLocation` (`Vị trí của bạn` / `Your location`) and the `missingKey` texts of the design table. Verify `pnpm --filter @travel/web test` (messages parity) passes.
- [x] 2.3 Commit (`feat(map): stub the VietMap map and its UI contract`) with source files only; check `git diff --cached --stat`; verify `pnpm lint && pnpm typecheck` pass.

## 3. Red tests (test files only)

- [x] 3.1 Main session, e2e groundwork: make sure Chromium is installed in the devcontainer (rebuild it, or `pnpm --filter @travel/web exec playwright install chromium` after the repo owner agrees); probe WebGL in headless Chromium (`canvas.getContext('webgl2')` in a blank page). In `apps/web/playwright.config.ts` replace the line `NEXT_PUBLIC_GOOGLE_MAPS_KEY: ''` with `NEXT_PUBLIC_VIETMAP_TILEMAP_KEY: 'e2e-tilemap-key'`, and add the launch args `--use-angle=swiftshader` and `--enable-unsafe-swiftshader` only if the probe found no WebGL. Verify the existing `auth.spec.ts` still passes with `pnpm test:e2e`.
- [x] 3.2 test-writer, unit tests citing REQ-41-1..REQ-41-6: `apps/web/src/config/map.test.ts` (`vietmapStyleUrl` for `tm-key-123`, `a b&c=d`, `  tm-key-123  `, `''`, 3 spaces; `initialMapViewState` equals `{ longitude: 106.0, latitude: 16.0, zoom: 5 }`; `userMapViewState` for Ha Noi `21.0285`, `105.8542` at zoom `13`, the two box corners `8.0`, `102.0` and `23.5`, `110.0`, and `null` for Bangkok, Singapore and the 4 points just outside the box from the spec); `apps/web/src/app/map/_components/user-position.test.ts` with a fake `geolocation` object (`getCurrentPosition` called `1` time with `{ enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }`, success gives `{ lat, lng }`, error codes `1`, `2`, `3` and `undefined` geolocation give `null`); `apps/web/src/app/map/_components/map-load-status.test.ts` (the 6 transitions of the design's state diagram, including `ready` + `error` stays `ready` and `failed` + `load` becomes `ready`); `apps/api/src/config/env.schema.test.ts` moved from `GOOGLE_MAPS_API_KEY` to `VIETMAP_API_KEY` (set to `k`, not set, the number `123` rejected, old Google name absent from the result); the `environment` mocks in `api.service.test.ts` and `auth.service.test.ts` use `vietmapTilemapKey`. Verify every new or changed assertion fails at an assertion or at `not implemented`, and paste the red vitest summary below.
- [x] 3.3 test-writer, browser e2e: in `apps/web/test/e2e/support/fixtures.ts` answer `https://maps.vietmap.vn/maps/styles/tm/style.json?apikey=e2e-tilemap-key` with `200` and `{ "version": 8, "sources": {}, "layers": [] }` (every other outside host stays aborted). New `apps/web/test/e2e/map.spec.ts` with `test`/`expect` from the fixtures, two flows. Viewing the map: happy path (REQ-41-1: open `/map`, the exact style URL is requested, the region `Bản đồ` reaches `aria-busy` `false`, the text `Không tải được bản đồ. Vui lòng thử lại.` is absent); failure (REQ-41-3: `page.route` answers the style URL with `401` and an empty body, the alert with that text is visible). Going to my position: happy path (REQ-41-5, REQ-41-7: `test.use` with `geolocation` `21.0285`, `105.8542` and the `geolocation` permission; the marker `Vị trí của bạn` is visible with its centre at most 4 px from the centre of the region; no request to the api and no `localStorage`, `sessionStorage` or cookie value contains `21.0285` or `105.8542`); failure (REQ-41-6: no permission given; the region reaches `aria-busy` `false`, no marker `Vị trí của bạn`, no load alert). Find the alert by role plus its text, because Next.js adds its own `alert` element for route announcements. Verify all four fail at an assertion and paste the red Playwright summary below.
- [x] 3.4 Commit (`test(map): REQ-41-1..REQ-41-7 failing tests`) with test files, `playwright.config.ts` and this `tasks.md` only; do not push.

Red summary (vitest):

```
pnpm --filter @travel/web exec vitest run
 Test Files  3 failed | 5 passed (8)
      Tests  60 failed | 45 passed (105)
 (the 5 passing files are unchanged tests, plus api.service.test.ts and
  auth.service.test.ts, whose environment mocks now use vietmapTilemapKey)

 ❯ src/config/map.test.ts (39 tests | 39 failed)
   every test fails at `Error: not implemented` (src/config/map.ts:34), thrown by
   vietmapStyleUrl (13 tests), initialMapViewState (1) and userMapViewState (25)
   × REQ-41-1: builds the style URL with the tilemap key tm-key-123
   × REQ-41-1: encodes the key `a b&c=d` in the style URL
   × REQ-41-1: drops the 2 spaces on each side of the key
   × REQ-41-1: trims first, then encodes: ... (4 cases)
   × REQ-41-1: opens on the Vietnam overview, longitude first
   × REQ-41-2: has no style URL for the empty key
   × REQ-41-2: has no style URL for a key of 3 spaces
   × REQ-41-2: has no style URL for a key of only ... (4 cases)
   × REQ-41-5: centres on Ha Noi (21.0285, 105.8542) at zoom 13
   × REQ-41-5: ... of the Vietnam box (lat, lng) is inside (12 cases: 4 corners, 4 edges, 4 just inside)
   × REQ-41-6: has no view for Bangkok (13.7563, 100.5018)
   × REQ-41-6: has no view for Singapore (1.3521, 103.8198)
   × REQ-41-6: has no view just outside the south|north|west|east edge (4 cases)
   × REQ-41-6: has no view for ... (6 cases far outside the box)
 ❯ src/app/map/_components/map-load-status.test.ts (9 tests | 9 failed)
   every test fails at `Error: not implemented` (map-load-status.ts:9), thrown by nextMapLoadStatus
   × REQ-41-3: loading + load becomes ready (the map finished loading)
   × REQ-41-3: loading + error becomes failed (the alert is shown)
   × REQ-41-3: failed + error stays failed
   × REQ-41-3: failed + load becomes ready (an early error is cleared)
   × REQ-41-3: ready + error stays ready (no alert after the map is ready)
   × REQ-41-3: ready + load stays ready
   × REQ-41-3: a wrong key (error, then nothing) ends failed
   × REQ-41-3: an early tile error followed by the first load ends ready
   × REQ-41-3: a tile error after the first load keeps the map ready
 ❯ src/app/map/_components/user-position.test.ts (12 tests | 12 failed)
   every test fails at `Error: not implemented` (user-position.ts:12), thrown by requestUserPosition
   × REQ-41-5: asks the browser 1 time, 10000 ms limit, no high accuracy, up to 300000 ms old
   × REQ-41-5: does not track the person (watchPosition is never called)
   × REQ-41-5: resolves to { lat: 21.0285, lng: 105.8542 } for a person in Ha Noi
   × REQ-41-5: returns the position of the browser as it is: ... (3 cases)
   × REQ-41-5: resolves when the browser answers before getCurrentPosition returns
   × REQ-41-6: resolves to null when the browser has no position API
   × REQ-41-6: resolves to null on error code 1 (permission denied)
   × REQ-41-6: resolves to null on error code 2 (position unavailable)
   × REQ-41-6: resolves to null on error code 3 (no position within 10000 ms)
   × REQ-41-6: does not ask again after an error (1 call, no retry)

pnpm --filter @travel/api exec vitest run src/config/env.schema.test.ts
 Test Files  1 failed (1)
      Tests  8 failed | 45 passed (53)   (the 45 are the unchanged tests)

 × validateEnv > keeps given values and coerces numbers from strings
   AssertionError: expected { NODE_ENV: 'test', PORT: 3011, …(7) } to deeply equal { NODE_ENV: 'test', PORT: 3011, …(8) }
 × validateEnv > rejects { VIETMAP_API_KEY: 123 } on a local run with the fake verifier
   AssertionError: expected [Function] to throw an error
 × REQ-41-4: holds VIETMAP_API_KEY `k` when it is set to `k`
   AssertionError: expected { NODE_ENV: 'development', …(6) } to deeply equal { NODE_ENV: 'development', …(7) }
 × REQ-41-4: starts without VIETMAP_API_KEY, a key the schema knows but does not default
   AssertionError: expected [ 'NODE_ENV', 'PORT', …(5) ] to include 'VIETMAP_API_KEY'
   (the scenario itself, "no VIETMAP_API_KEY when it is not set", is already true on
    the stub; the test is red on its first assertion, that a set key is kept)
 × REQ-41-4: rejects VIETMAP_API_KEY set to the number 123 and names the variable
   AssertionError: expected 'no error' to match /^Invalid environment variables: /
 × REQ-41-4: ignores the old GOOGLE_MAPS_API_KEY `k`: neither name is in the configuration
   AssertionError: expected [ 'NODE_ENV', 'PORT', …(6) ] to not include 'GOOGLE_MAPS_API_KEY'
 × REQ-41-4: does not validate the old GOOGLE_MAPS_API_KEY (the number 123 is ignored too)
   AssertionError: expected 'Invalid environment variables: [\n  {…' to be 'no error'
 × REQ-41-4: reads the key only from VIETMAP_API_KEY when both names are set
   AssertionError: expected { NODE_ENV: 'development', …(7) } to deeply equal { NODE_ENV: 'development', …(7) }
```

Red summary (Playwright):

```
pnpm test:e2e   (whole suite; `pnpm test:e2e -- <file>` does not filter)
  4 failed
  8 passed (31.6s)   (the 8 are auth.spec.ts, unchanged)

 ✘ map.spec.ts:89 › REQ-41-1 REQ-41-3 viewing the map › REQ-41-1: /map requests the VietMap style with the tilemap key, is busy until it answers, then ready
   Error: expect(received).toEqual(expected) // deep equality
   - Expected: Array [ "https://maps.vietmap.vn/maps/styles/tm/style.json?apikey=e2e-tilemap-key" ]
   + Received: Array []
   (expect.poll on the URLs requested from maps.vietmap.vn, 5000 ms)
 ✘ map.spec.ts:126 › REQ-41-1 REQ-41-3 viewing the map › REQ-41-3: a style request answered 401 with an empty body shows the load alert
   Error: expect(locator).toBeVisible() failed
   Locator: getByRole('alert').filter({ hasText: 'Không tải được bản đồ. Vui lòng thử lại.' })
   Expected: visible
   Error: element(s) not found
 ✘ map.spec.ts:153 › REQ-41-5 REQ-41-6 REQ-41-7 going to my position › position allowed in Ha Noi › REQ-41-5 REQ-41-7: the map centres on 21.0285, 105.8542 with the marker, and the position stays in the browser
   Error: expect(locator).toBeVisible() failed
   Locator: getByRole('img', { name: 'Vị trí của bạn', exact: true })
   Expected: visible
   Error: element(s) not found
 ✘ map.spec.ts:219 › REQ-41-5 REQ-41-6 REQ-41-7 going to my position › REQ-41-6: without the position permission the map is ready, with no marker and no alert
   Error: expect(locator).toHaveAttribute(expected) failed
   Locator:  getByRole('region', { name: 'Bản đồ', exact: true })
   Expected: "false"
   Received: "true"
```

## 4. Implementation (source files only)

- [x] 4.1 implementer, dependencies: `pnpm --filter @travel/web remove @vis.gl/react-google-maps` and `pnpm --filter @travel/web add maplibre-gl@^6.20.0 @vis.gl/react-maplibre@^8.1.3`; verify `pnpm install` succeeds with no change to `minimumReleaseAgeExclude` and that the lockfile resolves `maplibre-gl` to a release at least 21 days old.
- [x] 4.2 implementer, helpers: `vietmapStyleUrl`, `initialMapViewState`, `userMapViewState`, `nextMapLoadStatus`, `requestUserPosition`; verify `map.test.ts`, `map-load-status.test.ts` and `user-position.test.ts` are green.
- [x] 4.3 implementer, map: `TravelMap.tsx` renders the react-maplibre `Map` (style from `vietmapStyleUrl`, first view from `initialMapViewState`, `onLoad` and `onError` feeding `nextMapLoadStatus`, `maplibre-gl/dist/maplibre-gl.css` imported, attribution control left on), `aria-busy` and the `loadError` alert follow the status table of the design; on mount it calls `requestUserPosition(navigator.geolocation)` once, keeps the answer in component state only, and when `userMapViewState` gives a view it calls `jumpTo` on the map and renders a react-maplibre `Marker` (anchor `center`, `role="img"`, `aria-label` from `map.userLocation`); remove `googleMapsKey` from `environment.ts`; `apps/web/.env.example` documents `NEXT_PUBLIC_VIETMAP_TILEMAP_KEY` (tilemap key, referrer allowlist) in place of the Google key. Verify `pnpm --filter @travel/web build`, `pnpm --filter @travel/web test` and `pnpm test:e2e` are green.
- [x] 4.4 implementer, api: `VIETMAP_API_KEY` replaces `GOOGLE_MAPS_API_KEY` in `src/config/env.schema.ts` and `.env.example` (services key, server side only); comments in `src/providers/map/map-provider.interface.ts` and `map-provider.module.ts`, the `description` of `apps/api/package.json` and the comment in `packages/db/src/schema.ts` no longer name Google Maps. Verify `pnpm --filter @travel/api test` is green.
- [x] 4.5 Main session, docs and agent rules (subagents may not edit `.claude/`): `CLAUDE.md` (Layout, Boundaries: VietMap keys by side, the `ref_id` rule replacing the Google Maps terms rule, development cost line), `.claude/rules/web.md`, `.claude/rules/api.md`, the `frontend` skill (`SKILL.md`, `references/ui-styling.md` map styles, `references/routing-layout.md` map component), `README.md` (stack table, layout, key setup, env table), `docs/product/phase-1.md` (#11 row and diagram node, #41 added, map vendor paragraph, own reviews from #25, VietMap questions in place of the Google spike). Verify `pnpm format` leaves no diff and that searching the repo for `GOOGLE_MAPS`, `react-google-maps`, `Google Maps` and `Google map` finds only `.github/workflows/claude-review.yml`, `openspec/changes/` (this change and the archived auth change), the REQ-41-4 tests in `apps/api/src/config/env.schema.test.ts`, and two sentences in `docs/product/phase-1.md` (travellers using Google Maps today, and why Google Maps Platform is not used).
- [x] 4.6 Commit each step (`feat(map): ...`, `docs(map): ...`) with source files only; verify `pnpm lint && pnpm typecheck && pnpm test` is green before pushing.

## 4b. REQ-41-3 correction (found by a check with a made-up key)

VietMap answers `200` for the style with any key and `401` only for tiles, and MapLibre fires `load` after failed tiles, so the first version showed an empty map with no alert. Decision of the repo owner (2026-12-22): the alert stays once an error came before the first load.

- [x] 4b.1 Main session: update REQ-41-3 in the delta spec (tile failures, alert stays after `load`), the proposal and the design (context, decision row, flows, state diagram, risks); verify `pnpm exec openspec validate switch-map-to-vietmap --strict` passes; commit (`docs(map): REQ-41-3 keeps the load alert after failed tiles`).
- [x] 4b.2 test-writer: in `map-load-status.test.ts` the transition `failed` + `load` gives `failed`; in `map.spec.ts` the failure test of the map flow uses a style with one vector source whose tiles answer `401` and asserts the alert is shown and still there after the tile requests ended. Verify both fail at an assertion against the current code, paste the red summaries below, commit test files and this `tasks.md` only.
- [x] 4b.3 implementer: `nextMapLoadStatus` keeps `failed` on `load`; verify `pnpm --filter @travel/web test` and `pnpm test:e2e` are green; commit source only.

Red summary of 4b.2 (vitest):

```
pnpm --filter @travel/web exec vitest run
 Test Files  1 failed | 7 passed (8)
      Tests  3 failed | 103 passed (106)
 (106 = the 105 of before plus 1 new test, the wrong-key sequence; the other
  7 tests of map-load-status.test.ts, the 5 unchanged transitions among them,
  stay green)

 ❯ src/app/map/_components/map-load-status.test.ts (10 tests | 3 failed)
   × REQ-41-3: failed + load stays failed (the alert stays after the first load)
     AssertionError: expected 'ready' to be 'failed' // Object.is equality
     Expected: "failed"
     Received: "ready"
     (map-load-status.test.ts:24, nextMapLoadStatus('failed', 'load'))
   × REQ-41-3: a wrong key (2 tiles answer 401, then the first load) ends failed
     AssertionError: expected 'ready' to be 'failed' // Object.is equality
     (map-load-status.test.ts:48, the load after 2 errors)
   × REQ-41-3: the alert stays after the first load (a tile error while loading, then the load, ends failed)
     AssertionError: expected 'ready' to be 'failed' // Object.is equality
     (map-load-status.test.ts:55, the load after 1 error)
```

Red summary of 4b.2 (Playwright):

```
pnpm test:e2e   (whole suite)
  1 failed
  11 passed (32.8s)   (8 of auth.spec.ts and the 3 other tests of map.spec.ts, unchanged)

 ✘ map.spec.ts:195 › REQ-41-1 REQ-41-3 viewing the map › REQ-41-3: with a wrong key (style 200, every tile 401 with an empty body) the load alert shows, and stays after the map finished loading
   Error: the load alert is still shown after the first load of the map
   expect(locator).toBeVisible() failed
   Locator: getByRole('alert').filter({ hasText: 'Không tải được bản đồ. Vui lòng thử lại.' })
   Expected: visible
   Timeout: 5000ms
   Error: element(s) not found
   (map.spec.ts:288, the assertion after the last tile request ended. Everything
    before it passes on the current code: the alert is visible and `aria-busy`
    is `false` while 5 of the 6 tiles have their 401 and 1 is held back, the
    style answered 200, and after the held tile got its 401 the 6 requests
    ended and stayed quiet for 1000 ms. Same line in 5 of 5 runs with
    `playwright test test/e2e/map.spec.ts --repeat-each 5`: 5 failed, 15 passed.)
```

## 4c. REQ-41-1 correction: raster style (found by the check with the real key)

With the repo owner's tilemap key the tiles of the vector style `tm` answer `200`, but MapLibre cannot parse them (`Unable to parse the tile`), so the map stayed empty under the load alert. VietMap's raster style renders. Decision of the repo owner (2026-12-22): the map loads the raster style.

- [x] 4c.1 Main session: REQ-41-1 names `https://maps.vietmap.vn/api/maps/raster/styles.json`; REQ-41-3 "Wrong key" is the style answering `401` (the raster style refuses a wrong key); proposal, design (context, style row, flows, coverage, risks, open question) and the VietMap question list in `docs/product/phase-1.md` follow; verify `pnpm exec openspec validate switch-map-to-vietmap --strict` passes; commit (`docs(map): REQ-41-1 loads the VietMap raster style`).
- [x] 4c.2 test-writer: `map.test.ts` and the style route of `test/e2e/support/fixtures.ts` use the raster style URL; `map.spec.ts` gets the "Wrong key" failure test (style `401`) and its tile failure test uses a raster source. Verify the tests that name the URL fail at an assertion against the current code, paste the red summaries below, commit test files and this `tasks.md` only.
- [x] 4c.3 implementer: `VIETMAP_STYLE_URL` in `apps/web/src/config/map.ts` is the raster style URL; verify `pnpm lint && pnpm typecheck && pnpm test` and `pnpm test:e2e` are green; commit source only.
- [x] 4c.4 Main session: run `pnpm spec:check` and the web build bundle search of 5.2 again, and repeat the check with the real key (overview, a position in Da Nang, a position in Bangkok).

Red summary of 4c.2 (vitest):

```
pnpm --filter @travel/web exec vitest run
 Test Files  1 failed | 7 passed (8)
      Tests  7 failed | 99 passed (106)
 (the 7 are every test of map.test.ts that names the style URL; its other 32
  tests, no style URL without a key and the views, stay green, as do the 7
  other files)

 ❯ src/config/map.test.ts (39 tests | 7 failed)
   × REQ-41-1: builds the style URL with the tilemap key tm-key-123
     AssertionError: expected 'https://maps.vietmap.vn/maps/styles/t…' to be 'https://maps.vietmap.vn/api/maps/rast…' // Object.is equality
     Expected: "https://maps.vietmap.vn/api/maps/raster/styles.json?apikey=tm-key-123"
     Received: "https://maps.vietmap.vn/maps/styles/tm/style.json?apikey=tm-key-123"
   × REQ-41-1: encodes the key `a b&c=d` in the style URL
     Expected: "https://maps.vietmap.vn/api/maps/raster/styles.json?apikey=a%20b%26c%3Dd"
     Received: "https://maps.vietmap.vn/maps/styles/tm/style.json?apikey=a%20b%26c%3Dd"
   × REQ-41-1: drops the 2 spaces on each side of the key
     Expected: "https://maps.vietmap.vn/api/maps/raster/styles.json?apikey=tm-key-123"
     Received: "https://maps.vietmap.vn/maps/styles/tm/style.json?apikey=tm-key-123"
   × REQ-41-1: trims first, then encodes: a tab and a newline around the key
     Expected: "https://maps.vietmap.vn/api/maps/raster/styles.json?apikey=tm-key-123"
     Received: "https://maps.vietmap.vn/maps/styles/tm/style.json?apikey=tm-key-123"
   × REQ-41-1: trims first, then encodes: a space inside the key (kept, encoded)
     Expected: "https://maps.vietmap.vn/api/maps/raster/styles.json?apikey=a%20b"
     Received: "https://maps.vietmap.vn/maps/styles/tm/style.json?apikey=a%20b"
   × REQ-41-1: trims first, then encodes: a key of one character
     Expected: "https://maps.vietmap.vn/api/maps/raster/styles.json?apikey=k"
     Received: "https://maps.vietmap.vn/maps/styles/tm/style.json?apikey=k"
   × REQ-41-1: trims first, then encodes: `?`, `#`, `/` and `+` in the key
     Expected: "https://maps.vietmap.vn/api/maps/raster/styles.json?apikey=a%3Fb%23c%2Fd%2Be"
     Received: "https://maps.vietmap.vn/maps/styles/tm/style.json?apikey=a%3Fb%23c%2Fd%2Be"
```

Red summary of 4c.2 (Playwright):

```
pnpm test:e2e   (whole suite)
  5 failed
  8 passed (39.6s)   (the 8 are auth.spec.ts, unchanged)

 The page still requests maps/styles/tm/style.json, which the fixtures now
 abort like every other outside URL, so each test of map.spec.ts is red:
 3 at the missing request for the raster style, 2 at the load alert that the
 aborted style raises.

 ✘ map.spec.ts:168 › REQ-41-1 REQ-41-3 viewing the map › REQ-41-1: /map requests the VietMap style with the tilemap key, is busy until it answers, then ready
   Error: expect(received).toEqual(expected) // deep equality
   - Expected: Array [ "https://maps.vietmap.vn/api/maps/raster/styles.json?apikey=e2e-tilemap-key" ]
   + Received: Array [ "https://maps.vietmap.vn/maps/styles/tm/style.json?apikey=e2e-tilemap-key" ]
   (map.spec.ts:190, expect.poll on the URLs requested from maps.vietmap.vn, 5000 ms)
 ✘ map.spec.ts:205 › REQ-41-1 REQ-41-3 viewing the map › REQ-41-3: with a wrong key (the raster style answers 401 with an empty body) the load alert shows and the map is not busy
   Error: expect(received).toEqual(expected) // deep equality
   - Expected: Array [ 401 ]
   + Received: Array []
   (map.spec.ts:219, expect.poll on the statuses answered for the raster style
    URL, 5000 ms: the page never asked for it. The alert itself is shown on the
    current code, raised by the aborted old URL, which is why the test checks
    the answered request first.)
 ✘ map.spec.ts:228 › REQ-41-1 REQ-41-3 viewing the map › REQ-41-3: when the tiles of the raster style answer 401 with an empty body while the map loads, the load alert shows, and stays after the map finished loading
   Error: expect(received).toEqual(expected) // deep equality
   - Expected: Array [ 200 ]
   + Received: Array []
   (map.spec.ts:275, expect.poll on the statuses answered for the raster style
    URL, 5000 ms: the style with the raster source was never requested, so no
    tile was either)
 ✘ map.spec.ts:329 › REQ-41-5 REQ-41-6 REQ-41-7 going to my position › position allowed in Ha Noi › REQ-41-5 REQ-41-7: the map centres on 21.0285, 105.8542 with the marker, and the position stays in the browser
   Error: expect(locator).toHaveCount(expected) failed
   Locator:  getByRole('alert').filter({ hasText: /\S/ })
   Expected: 0
   Received: 1
   (map.spec.ts:356: the marker is shown in the centre, but the load alert is
    on the page)
 ✘ map.spec.ts:395 › REQ-41-5 REQ-41-6 REQ-41-7 going to my position › REQ-41-6: without the position permission the map is ready, with no marker and no alert
   Error: expect(locator).toHaveCount(expected) failed
   Locator:  getByRole('alert').filter({ hasText: 'Không tải được bản đồ. Vui lòng thử lại.' })
   Expected: 0
   Received: 1
   (map.spec.ts:405)

 Checked before the fixtures moved to the raster URL (style route still on the
 old URL, so the current code reaches the routes of the tests): the 2 REQ-41-3
 tests passed in 5 of 5 runs each (`playwright test test/e2e/map.spec.ts -g
 "REQ-41-3:" --repeat-each 5`: 10 passed), and the map requested 18 tiles for
 the overview, all of level 6 (x 48 to 53, y 28 to 30), first `6/50/29`, the
 tile under the centre. No test of map.spec.ts passes while the page loads the
 old URL.
```

## 5. Review and gates

- [ ] 5.1 Manual check with the real tilemap key (the repo owner sets `NEXT_PUBLIC_VIETMAP_TILEMAP_KEY` in `apps/web/.env.local` of this worktree): `/map` opens on the whole of Vietnam with styled controls and attribution and the browser asks for the position; after allowing it the map jumps to the real position at zoom 13 with the `Vị trí của bạn` marker on it and no alert (if the `loadError` alert shows with a valid key, note which request failed in the browser console: any map error before the first load raises it); after blocking it (site settings, then reload) the map stays on the whole of Vietnam with no marker and no alert; with a wrong key the `loadError` alert shows; with an empty key the `missingKey` notice shows; the browser network tab lists only `localhost` and `maps.vietmap.vn`.
- [x] 5.2 Bundle check: after `pnpm --filter @travel/web build`, searching `apps/web/.next` for `VIETMAP_API_KEY` and `maps.googleapis.com` finds 0 matches.
- [x] 5.3 Run the `reviewer` subagent on the branch and fix every blocking finding.
- [x] 5.4 Run `pnpm spec:check`, `pnpm test:e2e` and `pnpm test:mutation` for `apps/api`; verify the mutation score is at least 70%.
- [ ] 5.5 Open the PR with `.github/pull_request_template.md`, `Closes #41`, the env rename under a "Developers must" heading, labels `type: enhancement`, `priority: p1 high`, `status: in review` (issue #41 to `status: in review` too); add `claude-review` and answer or fix every comment; verify CI is green. The PR needs the other code owner's approval (it changes `CLAUDE.md`, `.claude/` and `apps/*/package.json`).

## Workflow follow-up

- Run `/openspec-archive-change switch-map-to-vietmap`; verify `openspec/specs/map/spec.md` holds REQ-41-1..REQ-41-7 and `pnpm spec:check` passes.
- Separate one-line PR: the `claude-review.yml` prompt names `VIETMAP_API_KEY` in place of `GOOGLE_MAPS_API_KEY`.
- On branch `feat/place-search`: rebase on `main` and update the change `add-place-search` for VietMap (`MAP_PROVIDER=fake|vietmap`, no session token, `ref_id` pattern, `401`/`423` mapping).
