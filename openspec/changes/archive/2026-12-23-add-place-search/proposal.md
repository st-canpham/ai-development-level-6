## Why

A traveller planning a trip wants to type the name of a café, a sight or a resort and see it on the map at once, without keeping another map app open next to ours. The web map is VietMap since PR #42 (issue #41), but the API has only a fake map provider with no places, so nothing can be searched yet. PBI-11 (issue #11), epic #10, milestone M1.

Spec tier: **Full** (7 requirements, first real VietMap adapter behind the `MAP_PROVIDER` port, new external service call and env var, cross-module: shared, api, web).

## What Changes

- `GET /places/autocomplete?q=&lat=&lng=`: up to 5 suggestions (`placeId`, `name`, `address`) for what the user is typing, ranked nearer to `lat`/`lng` first. Suggestions carry no coordinates (VietMap Autocomplete v4 does not return them).
- `GET /places/:placeId`: one place with `placeId`, `name`, `address` and `location` (`lat`, `lng`).
- `placeId` is the map provider's lookup reference (VietMap `ref_id`, for example `auto:RAkP...`). It is promised to work for the lookup that follows the search that returned it, not as a long-lived key: our own place IDs come with the trips change (issue #16).
- Both endpoints need an access token (guest or signed-in user): `401` without one, so strangers cannot spend the VietMap quota.
- Input validated by Zod schemas in `packages/shared`: `q` 2-100 characters after trimming, `lat` in [-90, 90], `lng` in [-180, 180], `placeId` 1-512 characters of `A-Z a-z 0-9 _ - :`; `400` otherwise, and the provider is not called.
- VietMap failure, wrong key (`401`), quota used up (`423`), an unreadable answer, or no answer within 5000 ms: `502` with code `MAP_PROVIDER_UNAVAILABLE`; an unknown place id: `404` with code `PLACE_NOT_FOUND`.
- `VietmapMapProvider` adapter for `autocompletePlaces` and `getPlace` (Autocomplete v4 and Place v4, plain `fetch`, addresses in the new 2-level format only: `display_type=1`). Route functions (`distanceMatrix`, `getRoute`) stay on the fake until PBI-17 and PBI-18.
- **BREAKING (internal port only)**: `MapProvider.searchPlaces(query, near)` becomes `autocompletePlaces({ query, near })` returning suggestions without a location. No HTTP endpoint used the old method.
- New env var `MAP_PROVIDER` (`fake` | `vietmap`, default `fake`): `vietmap` needs `VIETMAP_API_KEY`; production refuses `fake`. Tests, CI and browser e2e always run `fake`. `FakeMapProvider` gets a fixed list of Da Nang and Da Lat places so dev and e2e have something to find.
- Web `/map`: a search box (combobox) above the map that suggests as the user types (300 ms after the last key, from 2 characters, an older request is cancelled), and on a pick loads the place, flies the map to it at zoom 16 and pins a marker; a "selected place" panel shows its name and address; a provider error shows a message with a retry button. The search box works even when the map cannot be shown (no tilemap key).

## Capabilities

### New Capabilities

- `places`: finding places by name (autocomplete suggestions), getting one place with its coordinates, the errors of the map provider behind them, and which map provider the API uses.

### Modified Capabilities

None. `auth` requirements are reused, not changed: the existing access-token guard protects the new endpoints. `map` requirement REQ-41-7 (the person's position is sent in no request to the api) also binds the place search: its `lat`/`lng` are the Vietnam overview centre, the map centre after the person moved the map by hand, or the picked place. The rule that a picked place stays in view when the position arrives later modifies REQ-41-5 and is the separate change `keep-picked-place-in-view`.

## Impact

- **packages/shared**: `places.schema.ts` with `PlaceAutocompleteQuery`, `PlaceSuggestion`, `PlaceAutocompleteResponse`, `PlaceDetailsParams`, `PlaceResponse`, `PlaceErrorCode`, `PlaceErrorResponse`.
- **packages/core**: unchanged (no domain rule here: search and lookup are vendor calls; ranking comes from VietMap).
- **packages/db**: unchanged (nothing is stored).
- **apps/api**: new `places` module (controller, service, error helper) behind `AccessTokenGuard`; `MapProvider` port change; `FakeMapProvider` seed places; new `VietmapMapProvider`; `MapProviderModule` picks the adapter from `MAP_PROVIDER`; `MAP_PROVIDER` in `env.schema.ts` and `.env.example`.
- **apps/web**: `PlaceService` on `ApiService`, `places` endpoints, `PlaceSearch` combobox, selected-place panel, place marker and camera move in `TravelMap`, `places` messages in `messages/vi` and `messages/en`. No new env var.
- **Docs**: `CLAUDE.md` Boundaries line "local dev uses it too until the VietMap adapter and its `MAP_PROVIDER` switch land (#11)" becomes "local dev uses it too unless `MAP_PROVIDER=vietmap`"; the same in `README.md` and `.claude/rules/api.md`.
- **Dependencies**: `cmdk` in apps/web, brought by the shadcn `command` component (`pnpm --filter @travel/web ui:add command`); none in apps/api (Node `fetch`). New external service calls: VietMap Autocomplete v4 and Place v4 with the services key.
- **Cost**: VietMap has no search sessions. Each autocomplete request and each place request is 1 transaction of the key's quota (60,000 free transactions on the trial), so one search that ends with a pick costs about 3 to 6 transactions.

## Out of scope

- Place card with user ratings, reviews and editorial tags (PBI-33).
- Storing any place: our own place IDs, the `places` table and saving VietMap's name, address, coordinates and `ref_id` belong to the trips change (issue #16). No caching of suggestions or coordinates here.
- Refreshing stored places when a place moves or closes (later, after issue #16).
- Route functions on VietMap (`distanceMatrix`, `getRoute`): PBI-17 and PBI-18.
- Rate limiting per user and per-user quota for place endpoints (separate PBI before launch).
- Hiding the VietMap `ref_id` from clients (VietMap's "protect ref_id" advice): the reference is usable only with the server's key.
- Old 3-level addresses (ward, district, city): only the new 2-level format is requested and shown.
- Nearby search, category filters, trending or suggested places.
- Switching the web map or docs to VietMap (done in PR #42).

## Unchanged behavior

- `GET /health`, every `/auth/*` endpoint and `GET /me` keep their requests, responses and status codes.
- The `/map` page keeps REQ-41-1 to REQ-41-7 (REQ-41-5 is modified only by the change `keep-picked-place-in-view`): the VietMap raster style, the `missingKey` and `loadError` notices, the Vietnam overview, the move to the person's position and the "Vị trí của bạn" marker.
- Tests, CI and browser e2e never call VietMap services: the api runs `FakeMapProvider` and the e2e fixtures abort every request outside localhost except the faked style URL.
- `VIETMAP_API_KEY` stays in `apps/api` only; the web bundle holds only `NEXT_PUBLIC_*` values.
