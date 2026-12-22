## Context

See proposal.md (Why). What exists today and shapes the design:

- `apps/web/src/app/map/_components/TravelMap.tsx` renders a Google map through `@vis.gl/react-google-maps`, centred on Da Nang at zoom 13, or the `missingKey` notice when `NEXT_PUBLIC_GOOGLE_MAPS_KEY` is empty; load failure is detected through Google's `gm_authFailure` global. No page asks for the person's position.
- Browser e2e builds the web with an empty map key, so the map never renders in e2e; the fixtures abort every request outside localhost.
- Web unit tests (vitest) run without a DOM: only pure modules are unit-tested (`*.test.ts`), components are covered by browser e2e.
- `apps/api` declares `GOOGLE_MAPS_API_KEY` as an optional string that nothing reads; `MAP_PROVIDER` is always `FakeMapProvider`.
- VietMap has two keys: a tilemap key for the browser (referrer allowlist in its console; a Map API called with it answers `423`) and a services key for the backend. Its docs state that MapLibre and Mapbox GL accept its `style.json` URLs. Error codes: `401` wrong or missing key (empty body), `423` quota used up or API not enabled (plain text), `429` too many requests. Tiles are billed (1 transaction per 25 tiles).
- Checked against VietMap on 2026-12-22 with a made-up key: the vector `tm` `style.json` answers `200` for any key, and with no key at all (spec version 8, one vector source `openmaptiles` whose tiles carry the key, 187 layers); only the tile requests answer `401`, with an empty body and no CORS header, so the browser reports them as network errors. MapLibre still fires `load` after all tiles failed.
- Checked on 2026-12-22 with the repo owner's tilemap key: the tiles of every VietMap vector style (`maps/styles/tm`, `maps/styles/lm`, `api/maps/light`, `mt/tm`) answer `200` but are not Mapbox Vector Tiles (not gzip either), and MapLibre 6.20 reports `Unable to parse the tile` for each one. The raster style `api/maps/raster/styles.json` (one raster source, PNG tiles `tm/{z}/{x}/{y}@2x.png`, tile size 256, attribution `Vietmap@copyright`) renders in MapLibre. Unlike the vector styles it answers `401` with an empty body for a wrong or missing key. A services key in place of the tilemap key gives `423` `Your request is limited` on every tile. The `401` of the raster style carries no CORS header, so the browser reports a failed request and MapLibre raises an error without a status. With the real key on the final code: the overview loads 18 tiles and a position in Da Nang 24, all `200`, no alert, the marker in the centre of the region; a position in Bangkok keeps the overview.
- The browser Geolocation API works only on HTTPS or `localhost`, asks the person for permission, and counts its `timeout` from the moment permission is given.
- This capability has no HTTP endpoint or domain rule: the requirements describe what the web client requests and shows, and the pure parts (style URL, views, Vietnam box, load status, position request) stay unit-testable.

## Goals / Non-Goals

**Goals:**

- A working VietMap base map on `/map` that opens where the person is, and that later features (search marker, routes) can draw on.
- No Google Maps name left in code, env examples, rules or docs (the review-workflow prompt follows in its own PR).
- The map and the position flow are covered by browser e2e without reaching VietMap.

**Non-Goals:**

- Anything behind the `MAP_PROVIDER` port (PBI-11), other markers, routes, other styles.
- Following the person while they move, a "my location" button, remembering the position.
- A second e2e build without a key (see the coverage table).

## Design at a glance

| Topic | Choice | Rejected |
| --- | --- | --- |
| Map library | `maplibre-gl` `^6.20.0` + `@vis.gl/react-maplibre` `^8.1.3` | `@vietmap/vietmap-gl-js` (vendor fork, last stable release 6.0.1 in 2025-08, its package has no `main` entry and depends on `express`; not run); `react-map-gl` (same components, adds a `mapbox-gl` peer); Leaflet (enough for raster tiles, but MapLibre keeps the markers and later route lines and goes back to a vector style by changing one URL) |
| Style | VietMap raster street map, style `api/maps/raster/styles.json` | The vector styles `maps/styles/tm`, `maps/styles/lm`, `api/maps/light` and `mt/tm` (MapLibre cannot parse their tiles, seen with a real key); dark, hybrid and satellite (no need yet) |
| Key in the URL | Trimmed, then `encodeURIComponent` | Raw value (a key with `&` or a space breaks the query) |
| First view | Vietnam overview: `16.0`, `106.0`, zoom `5` | Da Nang at zoom 13 (today; a guess that is wrong for most people) |
| Position source | Browser Geolocation API, asked once when `/map` opens | Only on a button press (the position is then not the default); IP lookup (city-level, wrong on mobile data and VPN, needs a new service) |
| Position request | `getCurrentPosition` with `timeout` 10000 ms, `maximumAge` 300000 ms, no high accuracy | `watchPosition` (keeps the GPS on, map would keep moving); high accuracy (slower, battery) |
| Waiting for the position | Map shows the overview at once and moves when the position arrives | Creating the map only after the position is known (blank page while the permission prompt is open) |
| Move to the position | `jumpTo` (no animation) at zoom `13` | `flyTo` (loads tiles of every zoom between 5 and 13, which are billed, and makes e2e timing-dependent) |
| Outside Vietnam | Box check `8.0`-`23.5`, `102.0`-`110.0` in `apps/web/src/config/map.ts` | Country polygon (large data for a view default); `packages/core` (web does not depend on it and no API enforces this) |
| No position | Quiet: overview, no marker, no alert | An alert (a denied permission is the person's choice, not an error) |
| Position marker | react-maplibre `Marker` with our own element named from `map.userLocation` | MapLibre `GeolocateControl` (adds a button and tracking nobody asked for, its dot has no name we control) |
| Privacy | Position kept in component state only | Sending it to the api or keeping it in `localStorage` (no feature needs it) |
| Load failure | Any map `error` event before the first `load` event; the alert then stays, also after `load` | Clearing the alert on `load` (first version: a wrong key gave an empty map with no alert, because `load` fires after failed tiles); clearing it when a later tile loads (needs a tile-loaded signal not yet checked with a real key); fetching a tile ourselves first (second billed request); reading status codes from MapLibre errors (their shape is not a contract) |
| Load status | Pure function `nextMapLoadStatus(status, event)` | State logic inside the component (web unit tests have no DOM) |
| Env names | `NEXT_PUBLIC_VIETMAP_TILEMAP_KEY`, `VIETMAP_API_KEY` | Vendor-neutral `MAP_KEY` (hides that the two keys have different exposure rules) |
| API key rename | In this change | Leaving `GOOGLE_MAPS_API_KEY` until PBI-11 (docs and code would disagree for one PR) |
| Map in e2e | Fake key at build time, fixtures answer the style URL with an empty style, Playwright sets the position and permission | Empty key (map never renders, today's state); real VietMap (cost, flaky, breaks the localhost-only rule) |
| Missing key in e2e | Unit test of the style URL helper plus a manual check | Second web build without the key (about 1 more minute per e2e run) |
| Place data rule | Store only `ref_id` long-term until VietMap confirms its terms | Storing names, addresses and coordinates now (no written terms yet) |
| Review-workflow prompt | Separate PR after merge | Same PR (the Claude review does not run on a PR that changes its workflow) |

### Components

```mermaid
flowchart LR
  subgraph Web["apps/web /map"]
    Page["MapPage<br/>server component"]
    TM["TravelMap<br/>client component"]
    Cfg["config/map.ts<br/>style URL, views, box"]
    St["map-load-status.ts<br/>loading, ready, failed"]
    Pos["user-position.ts<br/>one position request"]
    Lib["react-maplibre<br/>Map and Marker"]
  end
  Env["NEXT_PUBLIC_VIETMAP_TILEMAP_KEY"]
  Geo["Browser Geolocation API"]
  VM[("maps.vietmap.vn<br/>style, tiles, glyphs")]
  Fake["e2e fixtures<br/>empty style"]
  FakeGeo["Playwright<br/>fake position"]

  subgraph API["apps/api"]
    EnvS["env.schema.ts<br/>VIETMAP_API_KEY"]
    Port["MAP_PROVIDER<br/>FakeMapProvider"]
  end

  Page --> TM
  Env --> Cfg
  TM --> Cfg
  TM --> St
  TM --> Pos
  Pos --> Geo
  Pos -.-> FakeGeo
  TM --> Lib
  Lib -- "tilemap key" --> VM
  Lib -.-> Fake
  EnvS -. "read from PBI-11 on" .-> Port
```

## Flows

### 1. Opening the map (REQ-41-1, REQ-41-3, REQ-41-5)

```mermaid
sequenceDiagram
  actor U as Person
  participant W as TravelMap
  participant M as MapLibre
  participant V as maps.vietmap.vn
  participant G as Geolocation API

  U->>W: opens /map
  Note over W: status loading<br/>aria-busy true
  W->>M: style URL, Vietnam overview
  W->>G: getCurrentPosition once
  M->>V: GET style.json?apikey=key
  V-->>M: style 200, one raster source
  M->>V: GET tiles with apikey
  alt tiles 200
    V-->>M: tiles
    M-->>W: load event
    Note over W: status ready<br/>aria-busy false
  else style or tiles 401, 423, 429, no answer
    V-->>M: error
    M-->>W: error events, then load
    Note over W: status failed, stays<br/>loadError alert
  end
  G-->>U: permission prompt
  alt allowed, inside Vietnam box
    G-->>W: latitude, longitude
    W->>M: jumpTo position, zoom 13
    Note over W: marker shown
  else denied, late, outside box
    G-->>W: error or far position
    Note over W: stays on overview<br/>no marker, no alert
  end
```

### 2. What the page shows (REQ-41-1, REQ-41-2, REQ-41-3)

```mermaid
flowchart TD
  O["Open /map"] --> K{"Tilemap key<br/>after trim"}
  K -- "empty" --> N["missingKey notice<br/>0 requests, no prompt"]
  K -- "not empty" --> R["GET style.json<br/>apikey = encoded key"]
  R --> S{"Style answer"}
  S -- "401 wrong key<br/>other status, no answer" --> F["loadError alert<br/>stays until reload"]
  S -- "200" --> T{"Tile answers<br/>before first load"}
  T -- "all 200" --> RD["map ready<br/>aria-busy false"]
  T -- "401" --> F
  T -- "423 quota or key type" --> F
  T -- "429 rate limit" --> F
  T -- "no answer" --> F
```

### 3. Which view the map takes (REQ-41-5, REQ-41-6)

```mermaid
flowchart TD
  A["Ask position once<br/>timeout 10000 ms"] --> P{"Browser answer"}
  P -- "no position API" --> OV["Vietnam overview<br/>16.0, 106.0, zoom 5"]
  P -- "permission denied" --> OV
  P -- "unavailable" --> OV
  P -- "timeout" --> OV
  P -- "position" --> B{"Latitude 8.0 to 23.5<br/>longitude 102.0 to 110.0"}
  B -- "no" --> OV
  B -- "yes" --> UV["Position, zoom 13<br/>marker shown"]
```

### 4. Load status (REQ-41-3)

```mermaid
stateDiagram-v2
  [*] --> loading
  loading --> ready: load event
  loading --> failed: error event
  failed --> failed: load event<br/>alert stays
  failed --> failed: error event
  ready --> ready: error event<br/>no alert
  ready --> ready: load event
```

| Status | `aria-busy` | `loadError` alert |
| --- | --- | --- |
| `loading` | `true` | hidden |
| `ready` | `false` | hidden |
| `failed` | `false` | shown |

### 5. Position of the page (REQ-41-5, REQ-41-6, REQ-41-7)

```mermaid
stateDiagram-v2
  [*] --> asking: page opens with a key
  asking --> located: position inside box
  asking --> none: denied, unavailable,<br/>timeout, outside box
  located --> [*]: page closed<br/>position dropped
  none --> [*]: page closed
```

| Position state | Map view | Marker |
| --- | --- | --- |
| `asking` | Vietnam overview | none |
| `located` | Position, zoom 13 | `Vị trí của bạn` |
| `none` | Vietnam overview | none |

### 6. VietMap keys by side (REQ-41-4)

```mermaid
flowchart LR
  TK["Tilemap key"] --> WEnv["apps/web<br/>NEXT_PUBLIC_VIETMAP_TILEMAP_KEY"]
  WEnv --> Browser["Browser bundle"]
  SK["Services key"] --> AEnv["apps/api<br/>VIETMAP_API_KEY"]
  AEnv -. "never" .-> Browser
  Old["GOOGLE_MAPS_API_KEY<br/>NEXT_PUBLIC_GOOGLE_MAPS_KEY"] --> Gone["ignored"]
```

## Reference tables

### Environment variables

| Variable | App | Holds | Replaces | When empty |
| --- | --- | --- | --- | --- |
| `NEXT_PUBLIC_VIETMAP_TILEMAP_KEY` | web | VietMap tilemap key (public, referrer allowlist) | `NEXT_PUBLIC_GOOGLE_MAPS_KEY` | `missingKey` notice, no VietMap request, no position prompt |
| `VIETMAP_API_KEY` | api | VietMap services key (server only) | `GOOGLE_MAPS_API_KEY` | api starts, key unused until PBI-11 |

### UI contract of `/map`

| Element | Role | Accessible name or text (vi / en) | i18n key |
| --- | --- | --- | --- |
| Page title | `heading` level 1 | `Bản đồ` / `Map` | `map.title` (unchanged) |
| Map container | `region`, `aria-busy` | `Bản đồ` / `Map` | `map.regionLabel` (new) |
| Position marker | `img` | `Vị trí của bạn` / `Your location` | `map.userLocation` (new) |
| Missing key notice | `alert` | `Chưa cấu hình NEXT_PUBLIC_VIETMAP_TILEMAP_KEY trong apps/web/.env.local nên chưa hiển thị được bản đồ.` / `NEXT_PUBLIC_VIETMAP_TILEMAP_KEY is not set in apps/web/.env.local, so the map cannot be shown.` | `map.missingKey` (text changed) |
| Load failure notice | `alert` | `Không tải được bản đồ. Vui lòng thử lại.` / `The map could not be loaded. Please try again.` | `map.loadError` (unchanged) |

### Pure helpers (unit-tested)

| Helper | File | Contract |
| --- | --- | --- |
| `vietmapStyleUrl(key)` | `apps/web/src/config/map.ts` | `null` for an empty or whitespace key, else the style URL with the trimmed, encoded key |
| `initialMapViewState()` | `apps/web/src/config/map.ts` | `{ longitude: 106.0, latitude: 16.0, zoom: 5 }` (MapLibre order: longitude first) |
| `userMapViewState(position)` | `apps/web/src/config/map.ts` | `{ longitude, latitude, zoom: 13 }` for a position inside the Vietnam box (edges included), else `null` |
| `nextMapLoadStatus(status, event)` | `apps/web/src/app/map/_components/map-load-status.ts` | The transitions of diagram 4 |
| `requestUserPosition(geolocation)` | `apps/web/src/app/map/_components/user-position.ts` | Promise of `{ lat, lng }` or `null`; calls `getCurrentPosition` once with `{ enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }`; `null` when `geolocation` is `undefined` or the error callback runs |

### Test coverage

| Requirement | Unit (vitest) | Browser e2e (`map.spec.ts`) |
| --- | --- | --- |
| REQ-41-1 | `vietmapStyleUrl` (key, encoding, trim), `initialMapViewState` | Happy path: exact style URL requested, region `Bản đồ` reaches `aria-busy` `false`, no load alert |
| REQ-41-2 | `vietmapStyleUrl` returns `null` for `''` and 3 spaces (the notice texts are part of the stub's UI contract) | None (one e2e build, with a key); manual check in the review group |
| REQ-41-3 | `nextMapLoadStatus` for all 6 transitions | Failures: the style answers `401`, the load alert shows; the style answers `200` with one raster source whose tiles answer `401`, the load alert shows and is still there after the tile requests ended |
| REQ-41-4 | `env.schema.test.ts` in apps/api (set, unset, `123`, old Google name) | None (no UI) |
| REQ-41-5 | `userMapViewState` (Ha Noi, box edges), `requestUserPosition` (one call, options, success) | Happy path: position `21.0285`, `105.8542` allowed, marker `Vị trí của bạn` at most 4 px from the region centre |
| REQ-41-6 | `userMapViewState` returns `null` (Bangkok, Singapore, 4 points just outside), `requestUserPosition` returns `null` (no API, denied, unavailable, timeout) | Failure: permission not given, map ready, no marker, no alert |
| REQ-41-7 | None | In the REQ-41-5 happy path: 0 api requests and no storage value contain `21.0285` or `105.8542` |

### Browser e2e setup

| Piece | Value | Edited by |
| --- | --- | --- |
| Web build env in `playwright.config.ts` | `NEXT_PUBLIC_VIETMAP_TILEMAP_KEY: 'e2e-tilemap-key'` (the Google line is removed) | Main session (subagents may not edit this file) |
| Style route in `test/e2e/support/fixtures.ts` | `https://maps.vietmap.vn/api/maps/raster/styles.json?apikey=e2e-tilemap-key` answers `200` with `{ "version": 8, "sources": {}, "layers": [] }` | test-writer |
| Map failure cases | One test answers the style route with `401` and an empty body; another overrides it with a style that has one raster source and one layer, and answers its tile URLs with `401` and an empty body | test-writer |
| Position allowed | `test.use({ geolocation: { latitude: 21.0285, longitude: 105.8542 }, permissions: ['geolocation'] })` in one `describe` | test-writer |
| Position not given | Default context (no `geolocation` permission) | test-writer |
| Every other host | Still aborted with `blockedbyclient` | unchanged |

## Decisions (details)

- **MapLibre over the VietMap SDK.** `@vis.gl/react-maplibre` is the sibling of the `@vis.gl` Google wrapper used today (same props style), targets `maplibre-gl` 6 and both are MIT / BSD-3-Clause. The VietMap SDK only matters if their style does not render in MapLibre; `TravelMap` is the single file that imports the library, so that swap stays inside it.
- **Overview first, then jump.** The permission prompt can stay open for any length of time, and a returning person who already allowed it gets the position in well under a second, so the map never waits for it. The jump happens once: there is no tracking, and no later position can move the map again.
- **The box is a view default, not a business rule.** It only decides whether a position is worth centring on a map of Vietnam. It includes parts of neighbouring countries near the border and leaves out points east of longitude `110.0`; both cases only change which view opens. If a later feature needs "inside Vietnam" as a rule the api enforces, that rule goes to `packages/core`.
- **Quiet when there is no position.** The overview is a complete, usable map, so a denied permission needs no message; the browser already shows its own blocked-permission icon.
- **Error before first load means failed, and failed stays.** VietMap can answer the style and still refuse the tiles (a quota that runs out, a key of the wrong type; its vector styles are even served to any key), and MapLibre fires `load` even when every tile failed, so `load` cannot clear the alert: with a wrong key or a used-up quota the person would see an empty map and no message. The price is that one tile lost to a weak network during the first load keeps the alert on a usable map until a reload. Errors after `ready` are ignored so one missing tile does not cover a usable map with an alert.
- **`aria-busy` on our own region, a named marker.** They give e2e and assistive technology observables ("the map finished loading", "this is where you are") that do not depend on the library's canvas.
- **Requirements at the web level.** The project context asks for API-level requirements so mobile can reuse them; a base map and the device position have no API behavior, and a mobile app will use a native map SDK and its own location permission. REQ-41-4 is the only server-side requirement.
- **`VIETMAP_API_KEY` stays optional.** Nothing reads it in this change; PBI-11 (REQ-11-6) adds the rule that `MAP_PROVIDER=vietmap` needs it.

## Risks / Trade-offs

| Risk | Mitigation |
| --- | --- |
| The raster map has its labels and icons inside the images: they blur between zoom levels, do not turn with the map, and VietMap's own places cannot be hidden or restyled. One view loads 18 to 24 PNG tiles against 8 to 10 vector tiles, so the tile quota is used about twice as fast | Accepted for the MVP: the position marker, and later place markers and route lines, are drawn by MapLibre on top of the images. The repo owner asks VietMap for vector tiles MapLibre can read; going back to a vector style changes one URL (REQ-41-1) |
| Headless Chromium has no WebGL, so MapLibre cannot start and the e2e happy paths fail (not probed: this devcontainer has no Chromium yet) | Task 3.1 probes WebGL first; if missing, the main session adds the launch args `--use-angle=swiftshader` and `--enable-unsafe-swiftshader` in `playwright.config.ts` |
| A permission prompt on page load is refused more often than one after a button press | It appears only on `/map`, whose purpose is the map; a refusal costs nothing (overview); a "my location" button can come later without changing these requirements |
| The map jumps after the person has already started to drag it | The position arrives at most 10000 ms after permission and only once; accepted for the MVP |
| The tile server sees which tiles the browser loads, so VietMap can infer the area a person looks at | Inherent to any hosted map; the coordinates themselves go to no server of ours (REQ-41-7) |
| The marker centre check in e2e is off by a few pixels (sub-pixel layout, marker anchor) | The spec allows 4 px; the marker uses the `center` anchor |
| `maplibre-gl` touches `window` during server rendering | `TravelMap` is a client component and the library creates the map in an effect; `pnpm build` and e2e (production build) prove it; if the import fails on the server, load the map with `next/dynamic` and `ssr: false` |
| One failed tile during the first load keeps the alert on a map that otherwise works | Accepted: the message asks to try again and a reload clears it; a later change can clear the alert when a tile loads, once that signal is checked with a real key |
| MapLibre 6 cannot find its worker file inside the Next bundle (`Worker failed to load`) | `TravelMap` passes `workerUrl`, a URL the bundler emits for `maplibre-gl/dist/maplibre-gl-worker.mjs` (same origin); covered by the e2e happy paths |
| MapLibre names its canvas `region` `Map` in every language, so in English two nested regions are called `Map` | Accepted for now (Vietnamese is the default locale); a follow-up can pass the map a localized canvas title |
| The tilemap key is public | Referrer allowlist and per-IP rate limit in the VietMap console; the key cannot call Map APIs (`423`) |
| Map controls look broken without the library CSS | `maplibre-gl/dist/maplibre-gl.css` is imported in `TravelMap`; seen in the manual check |
| Old env names are silently ignored after the merge | The `missingKey` notice names the new variable; README and the PR description list the rename |
| VietMap attribution and storage terms are unknown | Keep MapLibre's attribution control (it shows what the style declares: `Vietmap@copyright` for the raster style, seen on the map) and never hide it with CSS; store only `ref_id` until VietMap answers |
| No automated test renders the missing-key branch | The helper that decides it is unit-tested, the component only branches on `null`; manual check in task 5.1 |

## Migration Plan

1. Merge; each developer renames the two variables in their own env files (`NEXT_PUBLIC_GOOGLE_MAPS_KEY` to `NEXT_PUBLIC_VIETMAP_TILEMAP_KEY` in `apps/web/.env.local`, `GOOGLE_MAPS_API_KEY` to `VIETMAP_API_KEY` in `apps/api/.env`) and restricts the tilemap key to `localhost` referrers.
2. Open worktrees pick the change up by rebasing; `pnpm wt:setup` copies env files as they are.
3. A deployed site must be served over HTTPS, or browsers give no position (the map then stays on the overview).
4. Follow-up PR: the Google key name in the `claude-review.yml` prompt.
5. Rollback: revert the PR (no data, no migration).

## Open Questions

- Whether VietMap serves vector tiles in the Mapbox Vector Tile format, or which library reads its current vector tiles (asked by the repo owner; until then the map is raster).
- Which attribution VietMap requires on the map, and its terms on storing and caching place data (asked by the repo owner; neither changes this change's specs or tasks).
