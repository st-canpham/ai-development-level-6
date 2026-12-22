## Why

Google Maps Platform cannot be used from Vietnam (prohibited territory, decision of 2026-12-18 in epic #10), so no Google key can be created and the `/map` page of the web app shows no map. VietMap was chosen as the map vendor on 2026-12-22 after comparing Goong, VietMap and Track Asia. This change shows the VietMap map on `/map` and removes every Google Maps name from code and docs, so place search (PBI-11) can build on it. PBI-41 (issue #41), epic #10, milestone M1.

Spec tier: **Full** (7 requirements, new dependencies `maplibre-gl` and `@vis.gl/react-maplibre`, new external service, two apps touched).

## What Changes

- Web `/map` shows the VietMap street map as raster tiles, loaded through the style `https://maps.vietmap.vn/api/maps/raster/styles.json?apikey=<tilemap key>` (MapLibre cannot read the tiles of VietMap's vector styles, see the design). It opens on the whole of Vietnam (latitude `16.0`, longitude `106.0`, zoom `5`) in place of Da Nang.
- The map goes to the person's own position by default: when `/map` opens, the browser asks for the position permission once. With a position inside Vietnam (latitude `8.0` to `23.5`, longitude `102.0` to `110.0`) the map jumps to it at zoom `13` and shows a marker named "Vị trí của bạn" (`Your location` in English). Denied, unavailable, later than 10000 ms, unsupported or outside Vietnam: the map stays on the whole of Vietnam, with no marker and no alert.
- The position stays in the browser: it is sent in no request to the api and written to no storage.
- The map sits in a region named "Bản đồ" (`Map` in English) that reports `aria-busy` `true` while the map loads and `false` after.
- Missing tilemap key: the `missingKey` notice now names `NEXT_PUBLIC_VIETMAP_TILEMAP_KEY`, and no request goes to `maps.vietmap.vn`.
- Map load failure (map tiles refused for a wrong key `401`, used-up quota `423` or rate limit `429`, style not fetched, no network): the existing `loadError` notice, which stays until the page is reloaded. A failure after the map is ready does not raise the notice.
- **BREAKING (local env files)**: the web reads `NEXT_PUBLIC_VIETMAP_TILEMAP_KEY` in place of `NEXT_PUBLIC_GOOGLE_MAPS_KEY`; the api reads `VIETMAP_API_KEY` in place of `GOOGLE_MAPS_API_KEY` (still optional, still read by nothing until PBI-11). Developers rename the values in their own env files.
- Browser e2e builds the web with a fake tilemap key; the e2e fixtures answer the VietMap style URL with a local empty style and keep aborting every other request outside localhost.
- `docs/product/phase-1.md` also records two decisions already taken in epic #10: own reviews (PBI-25) move from phase 2 to phase 1 and the place card (PBI-33) shows only our own data, because no Google content is available.
- Docs and agent rules name VietMap: `CLAUDE.md`, `.claude/rules/web.md`, `.claude/rules/api.md`, the `frontend` skill, `README.md`, `docs/product/phase-1.md`. The Google Maps terms rule ("store only `place_id`") is replaced by: until VietMap confirms its terms in writing, store only the VietMap `ref_id` long-term; ratings, reviews and scores come from our own and open data.

## Capabilities

### New Capabilities

- `map`: the base map of the web app (which vendor style it loads, its first view, how it moves to the person's position, what is shown when the key is missing or the map cannot load) and which environment variable holds the VietMap key of each side.

### Modified Capabilities

None (`auth` is not touched).

## Impact

- **apps/web**: `TravelMap.tsx` (MapLibre map in place of the Google map), `src/config/map.ts` (style URL, first view, Vietnam box and position view helpers), a load-status helper and a position helper next to `TravelMap.tsx`, `src/config/environment.ts`, `messages/vi/map.json`, `messages/en/map.json`, `.env.example`, `playwright.config.ts`, `test/e2e/support/fixtures.ts`, new `test/e2e/map.spec.ts`.
- **apps/api**: `src/config/env.schema.ts` and `.env.example` (`VIETMAP_API_KEY`), comments in `src/providers/map`, `package.json` description. No endpoint changes.
- **packages/shared, packages/core**: unchanged. **packages/db**: one comment in `src/schema.ts` no longer names Google Maps.
- **Dependencies**: add `maplibre-gl` (`^6.20.0`, BSD-3-Clause) and `@vis.gl/react-maplibre` (`^8.1.3`, MIT) to apps/web; remove `@vis.gl/react-google-maps`. Both new versions are older than the 21-day release age, so no exclusion is needed.
- **External service**: VietMap tilemap (style, tiles, glyphs, sprites from `maps.vietmap.vn`), called only by the browser with the tilemap key. Tiles are billed as 1 transaction per 25 tiles, inside the free allowance for development.
- **Developers**: set `NEXT_PUBLIC_VIETMAP_TILEMAP_KEY` in `apps/web/.env.local` and restrict the key to `localhost` referrers in the VietMap console; the agent does not read or edit env files.

## Out of scope

- VietMap adapter behind the `MAP_PROVIDER` port, the `MAP_PROVIDER` switch and the place search box (PBI-11).
- Routes and the time matrix (PBI-17, PBI-18).
- A "my location" button, following the person while they move, an accuracy circle, and remembering the position or the permission answer between visits.
- A notice that explains how to allow the position after it was denied.
- Other markers, the traffic layer, dark or satellite styles, a retry button for the load notice.
- The prompt of `.github/workflows/claude-review.yml`, which names the Google server key: a one-line PR of its own after this one merges, because a PR that changes that file cannot get the Claude review (same as PR #37).
- Asking VietMap for written terms on storing and caching place data (the repo owner does this; tracked in epic #10).

## Unchanged behavior

- `GET /health`, every `/auth/*` endpoint and `GET /me` keep their requests, responses and status codes.
- The `/map` page keeps its title, and the texts of `map.title` and `map.loadError` in both languages.
- No other page asks for the position permission.
- The api still uses `FakeMapProvider` for every map call; tests and CI call no map vendor.
- Browser e2e still reaches no host outside localhost, and Google sign-in in e2e still uses the fake script.
- No server-side map key reaches the web bundle: the web holds only `NEXT_PUBLIC_*` values.
