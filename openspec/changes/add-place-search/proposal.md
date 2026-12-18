## Why

A traveller planning a trip wants to type the name of a café, a sight or a resort and see it on the map at once, without keeping Google Maps open next to the app. The web map is already Google (PR #30), but the API has only a fake map provider with no places, so nothing can be searched yet. PBI-11 (issue #11), epic #10, milestone M1.

Spec tier: **Full** (7 requirements, first real Google Maps Platform adapter behind the `MAP_PROVIDER` port, new external service and env var, cross-module: shared, api, web).

## What Changes

- `GET /places/autocomplete?q=&lat=&lng=&sessionToken=&lang=`: up to 5 suggestions (`placeId`, `name`, `address`) for what the user is typing, biased to a 50 km circle around `lat`/`lng`. Suggestions carry no coordinates (Google Autocomplete does not return them).
- `GET /places/:placeId?sessionToken=&lang=`: one place with `placeId`, `name`, `address` and `location` (`lat`, `lng`); the same `sessionToken` closes the Google autocomplete session, so the typing that led to it is not billed per request.
- Both endpoints need an access token (guest or signed-in user): `401` without one, so strangers cannot spend the Google quota.
- Input validated by Zod schemas in `packages/shared`: `q` 2-100 characters after trimming, `lat` in [-90, 90], `lng` in [-180, 180], `sessionToken` a UUID, `placeId` 1-255 characters of `A-Z a-z 0-9 _ -`; `400` otherwise, and the provider is not called.
- Google failure, Google quota or key refusal, or no answer within 5000 ms: `502` with code `MAP_PROVIDER_UNAVAILABLE`; an unknown place id: `404` with code `PLACE_NOT_FOUND`.
- `GoogleMapProvider` adapter for `autocompletePlaces` and `getPlace` (Places API (New), plain `fetch`, field masks with only the fields we show). Route functions (`distanceMatrix`, `getRoute`) stay on the fake until PBI-17 and PBI-18.
- **BREAKING (internal port only)**: `MapProvider.searchPlaces(query, near)` becomes `autocompletePlaces({ query, near, sessionToken, language })` returning suggestions without a location, and `getPlace` takes an optional session token and language. No HTTP endpoint used the old method.
- New env var `MAP_PROVIDER` (`fake` | `google`, default `fake`): `google` needs `GOOGLE_MAPS_API_KEY`; production refuses `fake`. Tests, CI and browser e2e always run `fake`. `FakeMapProvider` gets a fixed list of Da Nang and Da Lat places so dev and e2e have something to find.
- Web `/map`: a search box (combobox) above the map that suggests as the user types (300 ms debounce, one session token per search), and on a pick loads the place, pans the map to it at zoom 16 and pins a marker; a "selected place" panel shows its name and address; a provider error shows a message with a retry button. The search box works even when the map cannot be shown (no browser key).

## Capabilities

### New Capabilities

- `places`: finding places by name (autocomplete suggestions), getting one place with its coordinates, the errors of the map provider behind them, and which map provider the API uses.

### Modified Capabilities

None (`auth` requirements are reused, not changed: the existing access-token guard protects the new endpoints).

## Impact

- **packages/shared**: `places.schema.ts` with `PlaceAutocompleteQuery`, `PlaceSuggestion`, `PlaceAutocompleteResponse`, `PlaceDetailsParams`, `PlaceDetailsQuery`, `PlaceResponse`, `PlaceErrorCode`, `PlaceErrorResponse`, `PlaceLanguage`.
- **packages/core**: unchanged (no domain rule here: search and lookup are vendor calls; ranking comes from Google).
- **apps/api**: new `places` module (controller, service, error helper) behind `AccessTokenGuard`; `MapProvider` port change; `FakeMapProvider` seed places; new `GoogleMapProvider`; `MapProviderModule` picks the adapter from `MAP_PROVIDER`; `MAP_PROVIDER` in `env.schema.ts` and `.env.example`.
- **apps/web**: `PlaceService` on `ApiService`, `places` endpoints, `PlaceSearch` combobox, selected-place panel, marker and camera move in `TravelMap`, `places` messages in `messages/vi` and `messages/en`; optional `NEXT_PUBLIC_GOOGLE_MAP_ID` (needed by advanced markers; `DEMO_MAP_ID` when empty) in `.env.example`.
- **Docs**: `CLAUDE.md` Boundaries line "local dev uses it too unless `GOOGLE_MAPS_API_KEY` is set" becomes "unless `MAP_PROVIDER=google`" (the issue asks for an explicit switch with `fake` as the dev default).
- **Dependencies**: `cmdk` in apps/web, brought by the shadcn `command` component (`pnpm --filter @travel/web ui:add command popover`); none in apps/api (Node `fetch`). New external service: Google Places API (New), Autocomplete and Place Details, on the dev Cloud project with its daily quota cap.
- **Cost**: autocomplete requests in a session that ends with a details call are not billed; each picked place is one Place Details (Pro, because of `displayName`) call. Abandoned sessions are billed per autocomplete request.

## Out of scope

- Place card with Google rating, reviews and photos (PBI-33).
- Storing any Google content; only `place_id` may be stored later, by trips (PBI-15). No caching of suggestions or coordinates.
- Route functions on Google (`distanceMatrix`, `getRoute`): PBI-17 and PBI-18.
- Rate limiting per user and per-user quota for place endpoints (separate PBI before launch).
- Nearby search, category filters, trending or suggested places.
- Switching the web map or docs to Google (done in PR #30).

## Unchanged behavior

- `GET /health`, every `/auth/*` endpoint and `GET /me` keep their requests, responses and status codes.
- The `/map` page still shows the `missingKey` notice when `NEXT_PUBLIC_GOOGLE_MAPS_KEY` is empty and the `loadError` notice when Google rejects the browser key.
- Tests, CI and browser e2e never call Google: the api runs `FakeMapProvider` and the e2e fixtures abort every request outside localhost.
- `GOOGLE_MAPS_API_KEY` stays in `apps/api` only; the web bundle holds only `NEXT_PUBLIC_*` values.
