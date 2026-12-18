## Context

See proposal.md (Why). What exists today and shapes the design:

- `MAP_PROVIDER` port in `apps/api/src/providers/map` with `searchPlaces(query, near)`, `getPlace`, `distanceMatrix`, `getRoute`; only `FakeMapProvider` exists and it is built with no places. No endpoint uses the port yet.
- `GOOGLE_MAPS_API_KEY` is already an optional env var of apps/api; nothing reads it.
- Auth is done (`AccessTokenGuard`, guest sessions created by the web on first use), so endpoints can require a token without forcing sign-up.
- The web `/map` page renders a Google map (`@vis.gl/react-google-maps`) or the `missingKey` notice. Browser e2e runs with an empty browser key and aborts every request outside localhost, so in e2e the map never renders.
- Google Places API (New): Autocomplete returns `placeId` and text only (no coordinates); session tokens make the autocomplete requests of a session free when it ends with one Place Details call. Place Details is billed by the highest SKU in the field mask (`displayName` is Pro, `id`, `formattedAddress`, `location` are Essentials).

## Goals / Non-Goals

**Goals:**

- One HTTP contract for web and mobile; the Google key, quota and vendor format stay inside one adapter.
- Lowest Google cost per picked place: one billed Details call per search session.
- Tests, CI and e2e never reach Google; the adapter is tested against a stubbed `fetch`.

**Non-Goals:**

- Caching or storing Google content (ToS) and rate limiting (proposal "Out of scope").
- Domain rules in `packages/core`: nothing to decide here beyond input validation, which is a shared Zod schema.

## Design at a glance

| Topic | Choice | Rejected |
| --- | --- | --- |
| Search API | Autocomplete (New) with session token, then Place Details on pick | Text Search (New) on every keystroke (returns coordinates but each request is billed, no sessions) |
| Endpoints | `GET /places/autocomplete` + `GET /places/:placeId` | One `GET /places/search` returning coordinates (forces Text Search) |
| Session token | Client makes a UUID v4 per search, sends it on autocomplete and on the details call that ends it | Server-made token (needs server state per user) |
| Access | `AccessTokenGuard`, guest allowed | Public endpoints (anyone can spend the quota) |
| HTTP client | Node `fetch` + `AbortSignal.timeout(5000)` | `@googlemaps/places` SDK (gRPC, heavy, new dependency); axios in api (new dependency) |
| Details field mask | `id,displayName,formattedAddress,location` (Pro) | Essentials only without `displayName` (mobile would get a place with no name) |
| Provider switch | `MAP_PROVIDER=fake\|google`, default `fake`, production refuses `fake` | Google whenever `GOOGLE_MAPS_API_KEY` is set (a key copied into `.env` silently starts billing) |
| Fake data | Fixed seed list in `fake-places.ts` (Da Nang, Da Lat) | Empty fake (dev and e2e find nothing) |
| Errors | `502 MAP_PROVIDER_UNAVAILABLE`, `404 PLACE_NOT_FOUND` | Pass Google status through (leaks vendor details, 429 looks like our rate limit) |
| Web marker | `AdvancedMarker` with `NEXT_PUBLIC_GOOGLE_MAP_ID` (`DEMO_MAP_ID` when empty) | Legacy `Marker` (deprecated by Google since 2024) |
| Search UI | shadcn `Command` in a `Popover` (combobox with listbox, adds `cmdk`), 300 ms debounce | Hand-written ARIA combobox (keyboard and screen-reader behavior to rebuild); Google `PlaceAutocompleteElement` in the browser (needs Places API on the browser key, bypasses our API) |

### Components

```mermaid
flowchart LR
  subgraph Web["apps/web /map"]
    Search["PlaceSearch<br/>combobox"]
    Panel["SelectedPlace panel"]
    Map["TravelMap<br/>AdvancedMarker"]
    Svc["PlaceService<br/>(ApiService)"]
  end
  Mobile["Mobile app (later)"]

  subgraph API["apps/api"]
    Guard["AccessTokenGuard"]
    Ctrl["PlacesController<br/>/places"]
    PSvc["PlacesService"]
    Port["MAP_PROVIDER port"]
    GAd["GoogleMapProvider<br/>fetch · timeout 5000 ms"]
    FAd["FakeMapProvider<br/>seed places"]
  end

  Shared["packages/shared<br/>places.schema.ts"]
  Google[("Places API (New)")]

  Search --> Svc
  Svc -- "Bearer + sessionToken" --> Ctrl
  Mobile --> Ctrl
  Ctrl --> Guard
  Ctrl --> PSvc
  PSvc --> Port
  Port --> GAd
  Port -.-> FAd
  GAd --> Google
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
  participant G as Google Places

  U->>W: types "cầu r"
  Note over W: new session token T1<br/>wait 300 ms
  W->>A: GET /places/autocomplete<br/>q, lat, lng, T1, lang
  A->>P: autocompletePlaces
  P->>G: POST places:autocomplete (T1)
  G-->>P: predictions
  P-->>A: up to 5 suggestions
  A-->>W: 200 suggestions
  U->>W: picks "Cầu Rồng"
  W->>A: GET /places/:placeId?sessionToken=T1
  A->>P: getPlace
  P->>G: GET places/{id} (T1, field mask)
  G-->>P: id, name, address, location
  A-->>W: 200 place
  Note over W: pan to location, zoom 16<br/>pin marker, show panel<br/>drop T1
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
  O -- "5xx, 429, 403,<br/>network, timeout" --> E502["502 MAP_PROVIDER_UNAVAILABLE"]
```

### 3. Google status mapping in the adapter (REQ-11-4, REQ-11-7)

```mermaid
flowchart TD
  S["Google HTTP answer"] --> A{"Status"}
  A -- 200 --> M["map fields"]
  A -- "404 on details" --> N["null"]
  A -- "400 INVALID_ARGUMENT<br/>on details" --> N
  A -- "any other" --> X["MapProviderError"]
  NF["fetch throws or<br/>abort at 5000 ms"] --> X
  N --> E404["service: 404 PLACE_NOT_FOUND"]
  X --> E502["service: 502 MAP_PROVIDER_UNAVAILABLE"]
```

### 4. Search session on the web (REQ-11-1, REQ-11-3)

```mermaid
stateDiagram-v2
  [*] --> Idle
  Idle --> Typing: 2+ chars typed<br/>new UUID token
  Typing --> Typing: more chars<br/>same token
  Typing --> Idle: cleared below 2 chars
  Typing --> Failed: 502 or network error
  Failed --> Typing: retry button
  Typing --> Selected: option picked<br/>details with token
  Selected --> Idle: token dropped
  Selected --> Typing: types again<br/>new token
```

### 5. Provider selection at start-up (REQ-11-6)

```mermaid
flowchart TD
  S["api start"] --> P{"MAP_PROVIDER"}
  P -- "unset or fake" --> PR{"NODE_ENV<br/>production?"}
  PR -- yes --> F1["refuse: MAP_PROVIDER"]
  PR -- no --> FK["FakeMapProvider<br/>seed places"]
  P -- google --> K{"GOOGLE_MAPS_API_KEY<br/>set?"}
  K -- no --> F2["refuse: GOOGLE_MAPS_API_KEY"]
  K -- yes --> GG["GoogleMapProvider"]
  P -- other --> F3["refuse: MAP_PROVIDER"]
```

## Port

| Method | Before | After |
| --- | --- | --- |
| `autocompletePlaces` | `searchPlaces(query, near): Place[]` | `autocompletePlaces({ query, near, sessionToken, language }): PlaceSuggestion[]` |
| `getPlace` | `getPlace(placeId): Place \| null` | `getPlace(placeId, { sessionToken?, language }): Place \| null` |
| `distanceMatrix`, `getRoute` | unchanged | unchanged (fake only until PBI-17, PBI-18) |

`PlaceSuggestion` = `{ placeId, name, address }`; `Place` adds `location`. Both adapters throw `MapProviderError` for a failed call; `PlacesService` turns it into `502` and `null` into `404`, and cuts suggestions to 5.

## Endpoints and error codes

| Endpoint | Auth | Success | Errors |
| --- | --- | --- | --- |
| `GET /places/autocomplete?q&lat&lng&sessionToken&lang` | Bearer (guest or user) | `200 { suggestions: PlaceSuggestion[] }` | `400`, `401 AUTH_*`, `502 MAP_PROVIDER_UNAVAILABLE` |
| `GET /places/:placeId?sessionToken&lang` | Bearer (guest or user) | `200 Place` | `400`, `401 AUTH_*`, `404 PLACE_NOT_FOUND`, `502 MAP_PROVIDER_UNAVAILABLE` |

## Config

| Var | App | Values | Default | Notes |
| --- | --- | --- | --- | --- |
| `MAP_PROVIDER` | api | `fake`, `google` | `fake` | `google` needs `GOOGLE_MAPS_API_KEY`; production refuses `fake` |
| `GOOGLE_MAPS_API_KEY` | api | dev project key | empty | Places API (New) only, daily quota cap; never in web |
| `NEXT_PUBLIC_GOOGLE_MAPS_KEY` | web | browser key | empty | unchanged, Maps JavaScript API only |
| `NEXT_PUBLIC_GOOGLE_MAP_ID` | web | Map ID | `DEMO_MAP_ID` | new, needed by `AdvancedMarker`; public |

## Web UI contract

| Element | Role and accessible name (vi / en) | i18n key |
| --- | --- | --- |
| Search input | `combobox` "Tìm địa điểm" / "Search places" | `places.searchLabel` |
| Suggestions | `listbox`, each `option` named by place name | - |
| No result | text "Không tìm thấy địa điểm" / "No places found" | `places.noResults` |
| Error | `alert` "Không tải được địa điểm. Vui lòng thử lại." / "Could not load places. Please try again." | `places.loadError` |
| Retry | `button` "Thử lại" / "Retry" | `places.retry` |
| Selected place | `region` "Địa điểm đã chọn" / "Selected place" with name and address | `places.selected` |
| Attribution | text "Dữ liệu từ Google Maps" / "Data from Google Maps" under the list and panel | `places.attribution` |

## Decisions (details)

- **Autocomplete + Details over Text Search.** Text Search returns coordinates in one call, but a typing user sends 3 to 6 requests per search and each one is billed; with a session token only the final Details call is billed. The issue's "list has coordinates" criterion moves to the details step (REQ-11-3).
- **Client-made session token.** Google expects one token per user session; the client knows when a session starts and ends (pick), the server would need per-user state. The token is a random UUID with no user data; a reused token only costs money, never leaks data.
- **`fetch` without an SDK.** Two REST calls with a field mask do not justify the gRPC-based `@googlemaps/places` client or a new dependency under the 21-day release-age policy. The adapter takes `fetch` as a constructor argument so tests stub it.
- **Explicit `MAP_PROVIDER`.** The current CLAUDE.md rule (Google when the key is set) means copying an env file can start billing; an explicit switch with `fake` as the default matches the issue and the "development costs nothing" rule. CLAUDE.md is updated in the same PR.
- **Timeout in the adapter.** `AbortSignal.timeout(5000)` stops the Google call itself, so a slow Google never holds a socket; the service only maps errors.
- **Search box outside the map.** It renders above `TravelMap` and works without a browser key, so browser e2e can exercise it; the marker and camera move are skipped when no map is shown.

## Risks / Trade-offs

| Risk | Mitigation |
| --- | --- |
| A client never sends the details call, so each autocomplete request is billed | 300 ms debounce, 2-character minimum, dev daily quota cap and budget alert; per-user rate limit is a later PBI |
| `displayName` makes Details a Pro SKU | Accepted for a complete place object; revisit if cost per pick matters (name could come from the suggestion) |
| Google ToS: Places content shown outside a Google map needs attribution | Attribution text under the list and panel; nothing stored or cached |
| Fake seed data diverges from Google's shape | Both adapters satisfy the same port tests; adapter mapping tested against recorded Google JSON samples |
| `DEMO_MAP_ID` is for development | `.env.example` says to create a Map ID in the Cloud project before deploy |
| Coordinates in responses could be cached by clients | Web keeps them in component state only; a cache policy is checked in the trips spike (PBI-15) |

## Migration Plan

- No data migration. Deploy with `MAP_PROVIDER=google` and a restricted `GOOGLE_MAPS_API_KEY` (production refuses to start otherwise).
- Rollback: redeploy the previous version; nothing stored depends on this change.
