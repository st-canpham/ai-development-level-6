## Context

See proposal.md (Why). What exists today and shapes the design:

- `MAP_PROVIDER` port in `apps/api/src/providers/map` with `searchPlaces(query, near)`, `getPlace`, `distanceMatrix`, `getRoute`; only `FakeMapProvider` exists and it is built with no places. No endpoint uses the port yet.
- `VIETMAP_API_KEY` is already an optional env var of apps/api (PR #42); nothing reads it.
- Auth is done (`AccessTokenGuard`, guest sessions created by the web on first use), so endpoints can require a token without forcing sign-up.
- The web `/map` page renders a MapLibre map with the VietMap raster style (`@vis.gl/react-maplibre`), a "Vị trí của bạn" marker, or the `missingKey` notice. In browser e2e the fixtures answer the style URL with an empty style, so the map and its markers do render, without tiles.
- VietMap docs read on 2026-12-22 (Autocomplete v4, Place v4, Overview):

| Fact | Source |
| --- | --- |
| Autocomplete v4 returns up to 10 items with `ref_id`, `name`, `address`, `display` and no coordinates | docs |
| Place v4 takes `refid` and returns `display`, `name` (`""` for a street address), `address` (house number and street), `lat`, `lng` | docs |
| `display_type=1` gives the new 2-level address; the old 3-level format has its own `ref_id` for the same place | docs |
| `401` (empty body) for a wrong key, `423` (`Your request is limited`) for a used-up quota or a disabled API | docs, and seen on tiles in PR #42 |
| Each call is 1 transaction; no session token, no language parameter | docs |
| Answer for an unknown `refid`, whether a `ref_id` stays the same over time, terms for storing results | not documented |

## Goals / Non-Goals

**Goals:**

- One HTTP contract for web and mobile; the VietMap key, quota and vendor format stay inside one adapter.
- Fewest VietMap transactions per search: no call under 2 characters, one call per typing pause, one place call per pick.
- Tests, CI and e2e never reach VietMap services; the adapter is tested against a stubbed `fetch`.

**Non-Goals:**

- Storing or caching places, our own place IDs, and rate limiting (proposal "Out of scope").
- Domain rules in `packages/core`: nothing to decide here beyond input validation, which is a shared Zod schema.

## Design at a glance

| Topic | Choice | Rejected |
| --- | --- | --- |
| Search API | Autocomplete v4 while typing, then Place v4 on pick | Geocode v4 on every keystroke (meant for full addresses, not typing); Search v3 (older API) |
| Endpoints | `GET /places/autocomplete` + `GET /places/:placeId` | One `GET /places/search` returning coordinates (one Place call per suggestion: 6 transactions per keystroke) |
| Place id | VietMap `ref_id` as is, called a lookup reference in the spec | Our own UUID now (needs a table, dedupe and stored VietMap data: issue #16); an encoded `ref_id` (VietMap's advice, adds server state or crypto for no gain) |
| Address format | `display_type=1` (new 2-level) only | `display_type=5` (both formats: two `ref_id` per place and a larger answer) |
| Location bias | `focus=lat,lng` (ranking only) | `circle_center` + `circle_radius` (hides places outside the circle, a traveller searches other cities) |
| Result types | All layers | `layers=POI` (drops street addresses, which travellers also type) |
| Language | None, Vietnamese names | A `lang` parameter (VietMap has none, it would be ignored) |
| Access | `AccessTokenGuard`, guest allowed | Public endpoints (anyone can spend the quota) |
| Guest on the web | `PlaceSearch` calls `ensureSession()` of `AuthContext` before its first request, so a person who is not signed in searches as a guest | Asking the person to sign in before searching |
| HTTP client | Node `fetch` + `AbortSignal.timeout(5000)` | `@vietmap/vietmap-api` SDK or axios in api (new dependency for two GET calls) |
| Provider switch | `MAP_PROVIDER=fake\|vietmap`, default `fake`, production refuses `fake` | VietMap whenever `VIETMAP_API_KEY` is set (a key copied into an env file silently starts billing) |
| Fake data | Fixed seed list in `fake-places.ts` (Da Nang, Da Lat), 2-level addresses | Empty fake (dev and e2e find nothing) |
| Errors | `502 MAP_PROVIDER_UNAVAILABLE`, `404 PLACE_NOT_FOUND` | Pass the VietMap status through (leaks vendor details, `423` and `401` mean something else to our clients) |
| Web marker | MapLibre `Marker` + `flyTo` zoom 16 inside `TravelMap` | A second map component (two cameras to keep in step) |
| Search UI | shadcn `Command` with its list shown inline under the input (combobox with listbox, adds `cmdk`), 300 ms wait, older request cancelled | `Command` inside a `Popover` (a floating layer over the map for no gain while the box sits above the map); hand-written ARIA combobox (keyboard and screen-reader behavior to rebuild); calling VietMap from the browser (exposes the services key) |

### Components

```mermaid
flowchart LR
  subgraph Web["apps/web /map"]
    Search["PlaceSearch<br/>combobox"]
    Panel["SelectedPlace panel"]
    Map["TravelMap<br/>place Marker"]
    Svc["PlaceService<br/>(ApiService)"]
  end
  Mobile["Mobile app (later)"]

  subgraph API["apps/api"]
    Guard["AccessTokenGuard"]
    Ctrl["PlacesController<br/>/places"]
    PSvc["PlacesService"]
    Port["MAP_PROVIDER port"]
    VAd["VietmapMapProvider<br/>fetch · timeout 5000 ms"]
    FAd["FakeMapProvider<br/>seed places"]
  end

  Shared["packages/shared<br/>places.schema.ts"]
  Vietmap[("VietMap<br/>Autocomplete v4, Place v4")]
  Tiles[("VietMap tiles<br/>tilemap key")]

  Search --> Svc
  Svc -- "Bearer" --> Ctrl
  Mobile --> Ctrl
  Ctrl --> Guard
  Ctrl --> PSvc
  PSvc --> Port
  Port --> VAd
  Port -.-> FAd
  VAd -- "services key" --> Vietmap
  Map --> Tiles
  Ctrl -. "Zod DTOs" .-> Shared
  Svc -. "types" .-> Shared
  Svc --> Panel
  Svc --> Map
```

## Flows

### 1. Type, pick, show (REQ-11-1, REQ-11-3, REQ-11-7)

```mermaid
sequenceDiagram
  actor U as User
  participant W as Web PlaceSearch
  participant A as API /places
  participant P as MAP_PROVIDER
  participant V as VietMap

  U->>W: types "cầu r"
  Note over W: wait 300 ms<br/>cancel older request
  W->>A: GET /places/autocomplete<br/>q, lat, lng
  A->>P: autocompletePlaces
  P->>V: GET autocomplete/v4<br/>text, focus, display_type=1
  V-->>P: up to 10 items
  P-->>A: suggestions
  A-->>W: 200, first 5 suggestions
  U->>W: picks "Cầu Rồng"
  W->>A: GET /places/:placeId
  A->>P: getPlace
  P->>V: GET place/v4 refid
  V-->>P: display, name, lat, lng
  A-->>W: 200 place
  Note over W: fly to location, zoom 16<br/>pin marker, show panel
```

### 2. Request outcomes (REQ-11-2, REQ-11-3, REQ-11-4, REQ-11-5)

```mermaid
flowchart TD
  R["GET /places/..."] --> T{"Valid access<br/>token?"}
  T -- no --> E401["401 AUTH_REQUIRED<br/>or AUTH_TOKEN_*"]
  T -- yes --> V{"Zod schema<br/>passes?"}
  V -- no --> E400["400 validation"]
  V -- yes --> C["call provider"]
  C --> O{"Provider result"}
  O -- "answer in under 5000 ms" --> F{"Place found?"}
  F -- yes --> OK["200"]
  F -- "no (details)" --> E404["404 PLACE_NOT_FOUND"]
  O -- "5xx, 423, 401, unreadable,<br/>network, timeout" --> E502["502 MAP_PROVIDER_UNAVAILABLE"]
```

### 3. VietMap answer mapping in the adapter (REQ-11-4, REQ-11-7)

```mermaid
flowchart TD
  S["VietMap HTTP answer"] --> A{"Status"}
  A -- "200 autocomplete" --> J{"JSON array?"}
  J -- yes --> M["map items<br/>skip empty ref_id or name"]
  J -- no --> X["MapProviderError"]
  A -- "200 place" --> L{"lat and lng<br/>are numbers?"}
  L -- yes --> M2["map place<br/>name or address"]
  L -- no --> N["null"]
  A -- "400 or 404 on place" --> N
  A -- "any other" --> X
  NF["fetch throws or<br/>abort at 5000 ms"] --> X
  N --> E404["service: 404 PLACE_NOT_FOUND"]
  X --> E502["service: 502 MAP_PROVIDER_UNAVAILABLE"]
```

### 4. Search box states on the web (REQ-11-1, REQ-11-3, REQ-11-4)

```mermaid
stateDiagram-v2
  [*] --> Idle
  Idle --> Waiting: 2+ chars typed
  Waiting --> Waiting: more chars<br/>timer restarts
  Waiting --> Idle: cleared below 2 chars
  Waiting --> Loading: 300 ms without a key
  Loading --> Waiting: more chars<br/>request cancelled
  Loading --> Listed: 200 suggestions
  Loading --> Failed: 502 or network error
  Failed --> Loading: retry button
  Listed --> Waiting: more chars
  Listed --> Selected: option picked<br/>place loaded
  Listed --> Failed: place call fails
  Selected --> Waiting: types again
```

### 5. Provider selection at start-up (REQ-11-6)

```mermaid
flowchart TD
  S["api start"] --> P{"MAP_PROVIDER"}
  P -- "unset or fake" --> PR{"NODE_ENV<br/>production?"}
  PR -- yes --> F1["refuse: MAP_PROVIDER"]
  PR -- no --> FK["FakeMapProvider<br/>seed places"]
  P -- vietmap --> K{"VIETMAP_API_KEY<br/>set and not empty?"}
  K -- no --> F2["refuse: VIETMAP_API_KEY"]
  K -- yes --> VV["VietmapMapProvider"]
  P -- other --> F3["refuse: MAP_PROVIDER"]
```

## Port

| Method | Before | After |
| --- | --- | --- |
| `autocompletePlaces` | `searchPlaces(query, near): Place[]` | `autocompletePlaces({ query, near }): PlaceSuggestion[]` |
| `getPlace` | `getPlace(placeId): Place \| null` | unchanged |
| `distanceMatrix`, `getRoute` | unchanged | unchanged (fake only until PBI-17, PBI-18) |

`PlaceSuggestion` = `{ placeId, name, address }`; `Place` adds `location`. Both adapters throw `MapProviderError` for a failed call; `PlacesService` turns it into `502` and `null` into `404`, and cuts suggestions to 5.

## VietMap field mapping

| Our field | Autocomplete v4 item | Place v4 answer |
| --- | --- | --- |
| `placeId` | `ref_id` | the `refid` that was requested (the answer has none) |
| `name` | `name` | `name`, or `address` when `name` is `""` |
| `address` | `address` (ward, province) | `display` (full string) |
| `location` | none | `lat`, `lng` |

## Endpoints and error codes

| Endpoint | Auth | Success | Errors |
| --- | --- | --- | --- |
| `GET /places/autocomplete?q&lat&lng` | Bearer (guest or user) | `200 { suggestions: PlaceSuggestion[] }` | `400`, `401 AUTH_*`, `502 MAP_PROVIDER_UNAVAILABLE` |
| `GET /places/:placeId` | Bearer (guest or user) | `200 Place` | `400`, `401 AUTH_*`, `404 PLACE_NOT_FOUND`, `502 MAP_PROVIDER_UNAVAILABLE` |

## Config

| Var | App | Values | Default | Notes |
| --- | --- | --- | --- | --- |
| `MAP_PROVIDER` | api | `fake`, `vietmap` | `fake` | new; `vietmap` needs `VIETMAP_API_KEY`; production refuses `fake` |
| `VIETMAP_API_KEY` | api | services key | empty | unchanged; Autocomplete v4 and Place v4 must be enabled for it; never in web |
| `NEXT_PUBLIC_VIETMAP_TILEMAP_KEY` | web | tilemap key | empty | unchanged, renders the map only |

## Web UI contract

| Element | Role and accessible name (vi / en) | i18n key |
| --- | --- | --- |
| Search input | `combobox` "Tìm địa điểm" / "Search places" | `places.searchLabel` |
| Suggestions | `listbox`, each `option` named by place name | - |
| No result | text "Không tìm thấy địa điểm" / "No places found" | `places.noResults` |
| Error | `alert` "Không tải được địa điểm. Vui lòng thử lại." / "Could not load places. Please try again." | `places.loadError` |
| Retry | `button` "Thử lại" / "Retry" | `places.retry` |
| Selected place | `region` "Địa điểm đã chọn" / "Selected place" with name and address | `places.selected` |
| Place marker | `img` named by the place name, inside the map region | - |
| Attribution | text "Dữ liệu địa điểm từ VietMap" / "Place data from VietMap" under the list and panel | `places.attribution` |

## Decisions (details)

- **Autocomplete + Place over one search call.** VietMap bills every call and Autocomplete has no coordinates, so a single endpoint with coordinates would add one Place call per suggestion on every typing pause. Coordinates are fetched once, for the picked place (REQ-11-3).
- **`ref_id` as `placeId`, for lookup only.** The same place has a different `ref_id` per address format, and the docs do not say whether a `ref_id` survives a data update. Nothing here stores it, so the risk stays out of this change; the spec says clients do not keep it. Issue #16 adds our own place ID and stores VietMap's name, address, coordinates and `ref_id` as one source of a place.
- **`placeId` pattern allows `:` and 512 characters.** Documented `ref_id` values are `auto:` plus about 130 characters of `A-Z a-z 0-9 _ -`; Geocode v4 uses `geocode:`. The web encodes the id in the path.
- **New 2-level addresses only.** One format means one `ref_id` per place from our calls and one way to show an address. A user can still type an old district name; VietMap matches it and answers in the new format (stated for `display_type=3` in the docs, to confirm in the manual check).
- **`fetch` without an SDK.** Two GET calls do not justify a dependency under the 21-day release-age policy. The adapter takes `fetch` as a constructor argument so tests stub it. The key goes in the query string because VietMap accepts nothing else, so the adapter never logs or rethrows a request URL.
- **Explicit `MAP_PROVIDER`.** Choosing VietMap whenever a key is present means copying an env file can start spending the quota; an explicit switch with `fake` as the default matches the issue and the "development costs nothing" rule.
- **Timeout in the adapter.** `AbortSignal.timeout(5000)` stops the VietMap call itself, so a slow VietMap never holds a socket; the service only maps errors.
- **Search box outside the map.** It renders above `TravelMap` and works without a tilemap key; the marker and camera move are skipped when no map is shown. `lat`/`lng` of a search never come from the person's position (REQ-41-7): they are the picked place when one is shown, else the map centre after the person last moved the map by hand (a move that carries a pointer, wheel, touch or key event), else the Vietnam overview centre (`16.0, 106.0`). A move made by the page itself (the jump to the person's position, the flight to a picked place) is never reported. A hand move whose centre is less than 5000 m from the person's known position is ignored too, so zooming or nudging the map around one's own position does not turn the position into a search centre; the search keeps its previous centre.
- **A picked place wins over the person's position.** If the browser position arrives after a place was picked, the map stays on the place; the position marker still shows. This modifies REQ-41-5 and is specified in the change `keep-picked-place-in-view`.

## Risks / Trade-offs

| Risk | Mitigation |
| --- | --- |
| Every typing pause is 1 transaction; a script with a guest token can spend the quota | 300 ms wait, 2-character minimum, cancelled requests, key usage alerts in the VietMap console; per-user rate limit is a separate PBI before launch |
| Unknown `refid`: VietMap's answer is not documented | Adapter treats `400`, `404` and a `200` without numeric `lat`/`lng` as not found, everything else as `502`; task 5.1 checks the real answer and the spec is corrected first if it differs |
| `ref_id` may change between searches or over time | Not stored in this change; task 5.1 records whether two searches give the same `ref_id`; decided in issue #16 |
| VietMap terms for showing or storing results are not confirmed in writing | Nothing stored or cached here; attribution text shown; the question to VietMap is tracked in `docs/product/phase-1.md` and issue #16 |
| Services key in the request URL | Adapter errors carry no URL; `502` body has a fixed message (REQ-11-4); test asserts the key is absent |
| Fake seed data diverges from VietMap's shape | Both adapters satisfy the same port tests; adapter mapping tested against the JSON samples of the docs |
| Search results are not ranked near the person unless they move the map at least 5000 m away from their position or pick a place | Accepted to keep the REQ-41-7 promise (owner's decision, 2026-12-22); typing the city name still finds it |
| A person outside the Vietnam box gets no jump to their position, so the 5000 m guard is off for them: dragging the map by hand onto their own location would send that centre | Accepted: it needs a deliberate drag across the region to one's own spot, and the centre is a view the person chose; revisit if the map ever follows positions outside Vietnam |
| Suggestions show only ward and province, two branches of one chain look alike | `name` carries the house number and street for addresses; the panel shows the full `display` string after a pick |

## Migration Plan

- No data migration. Deploy with `MAP_PROVIDER=vietmap` and `VIETMAP_API_KEY` (production refuses to start otherwise).
- Developers: nothing to change; `MAP_PROVIDER` defaults to `fake`.
- Rollback: redeploy the previous version; nothing stored depends on this change.

## Manual check with the real provider (2026-12-23)

Run through our api on a guest session, `MAP_PROVIDER=vietmap`, Trial account.

| Check | Result |
| --- | --- |
| `q=cầu rồng` | `200`, 5 suggestions, first "Cầu Rồng" / "Phường Hải Châu, Thành phố Đà Nẵng"; every address in the 2-level format |
| `q=quận 5` | `200`, 5 wards (first "Phường An Đông", Thành phố Hồ Chí Minh); the old district name still matches, loosely: wards of other cities are listed too |
| `q=197 trần phú đà nẵng` | first suggestion "197 Đường Trần Phú" / "Phường Hải Châu, Thành phố Đà Nẵng" |
| `q=zzzqqqxxyy` | `200` with no suggestion |
| `GET /places/:placeId` for the first "Cầu Rồng" | `200`, `16.0610, 108.2257`, address "Cầu Rồng, Phường Hải Châu, Thành phố Đà Nẵng" (the `display` text, so it repeats the name) |
| Made-up `refid` (`auto:` + 120 letters, and a short one) | our api answers `404 PLACE_NOT_FOUND`, so VietMap gave one of the three answers the adapter maps to it; which one was not observed (the adapter keeps no trace of the provider answer) |
| Same query, `focus` `16,106` and `21.03,105.85` | the order changes, and the 3 places in both lists carry the same `ref_id` |
| `ref_id` length | 111 to 196 characters, inside the 512 limit |
| `/docs` | both endpoints listed with Bearer auth |
| Browser on `/map` | suggestions listed, picking one shows the place card; requests go to the web app and the api only, none to `maps.vietmap.vn/api/*` |

With the tilemap key set, picking "Cầu Rồng" moves the map to the bridge at street level and pins the marker on it; the only browser request to `maps.vietmap.vn/api/*` is the raster style of the map.

## Open Questions

- What does Place v4 answer for an unknown `refid`? (task 5.1)
- Is a `ref_id` stable across searches and over time? (task 5.1, then VietMap in writing, for issue #16)
- May we store VietMap's name, address and coordinates? (VietMap in writing, for issue #16; the owner accepted storing them for now on 2026-12-22)
