## 1. Spec

- [ ] 1.1 Commit the approved proposal, design, delta spec and tasks (`docs(places): propose place search on the map`); verify `pnpm exec openspec validate add-place-search --strict` passes. Move issue #11 to `status: in progress`.

## 2. Stub commit (source files only)

- [ ] 2.1 `packages/shared/src/schemas/places.schema.ts` (exported from `index.ts`): `PlaceLanguageSchema` (`vi` | `en`, default `vi`), `PlaceAutocompleteQuerySchema` (`q` trimmed 2-100, `lat`/`lng` coerced numbers in range, `sessionToken` UUID, `lang`), `PlaceSuggestionSchema`, `PlaceAutocompleteResponseSchema`, `PlaceDetailsParamsSchema` (`placeId` `^[A-Za-z0-9_-]{1,255}$`), `PlaceDetailsQuerySchema` (optional `sessionToken`, `lang`), `PlaceResponseSchema`, `PlaceErrorCodeSchema` (`PLACE_NOT_FOUND`, `MAP_PROVIDER_UNAVAILABLE`), `PlaceErrorResponseSchema`, and the constants `PLACE_QUERY_MIN_LENGTH` (2), `PLACE_QUERY_MAX_LENGTH` (100), `PLACE_SUGGESTION_LIMIT` (5); verify `pnpm --filter @travel/shared build`.
- [ ] 2.2 `apps/api/src/providers/map`: port change in `map-provider.interface.ts` (`autocompletePlaces`, `getPlace` options, `PlaceSuggestion`, `MapProviderError`); `fake-places.ts` with the seed list (including `fake-cau-rong` and `fake-cafe-da-lat-mong-mo` exactly as in the spec); `FakeMapProvider.autocompletePlaces` and `GoogleMapProvider` (constructor: api key, `fetch`) with bodies that throw `not implemented` (`distanceMatrix` and `getRoute` of the Google adapter keep throwing until PBI-17, PBI-18); `MapProviderModule` factory signature reading `MAP_PROVIDER`; verify `pnpm --filter @travel/api typecheck`.
- [ ] 2.3 `apps/api`: `MAP_PROVIDER` in `env.schema.ts` (declared, start-up rules not yet enforced) and `.env.example` (commented explanation, `fake` default); `src/modules/places/` with `PlacesModule`, `PlacesController` (`GET /places/autocomplete`, `GET /places/:placeId`, `AccessTokenGuard`, Swagger decorators, Zod DTOs in `places.dto.ts`), `PlacesService` and `placeError()` throwing `not implemented`; register in `AppModule`; verify `pnpm --filter @travel/api typecheck` and that the existing health and auth tests still pass.
- [ ] 2.4 `apps/web` UI contract: `pnpm --filter @travel/web ui:add command popover` (verify `pnpm install` respects the 21-day release age without exclusions); `ENDPOINT.places`; `PlaceService` with `autocomplete()` and `getPlace()` throwing `not implemented`; `PlaceSearch` shell (combobox "Tìm địa điểm", listbox, alert, "Thử lại" button), `SelectedPlace` region shell, both placed on `/map` above `TravelMap`; `places.*` keys from the design table in `messages/vi` and `messages/en`; `NEXT_PUBLIC_GOOGLE_MAP_ID` in `environment.ts` and `.env.example`; verify `pnpm --filter @travel/web typecheck` and `pnpm --filter @travel/web test` (messages parity test).
- [ ] 2.5 Commit (`feat(places): stub place search API, adapters and UI contract`) with source files only; check `git diff --cached --stat`; verify `pnpm lint && pnpm typecheck` pass.

## 3. Red tests (test-writer subagent, test files only)

- [ ] 3.1 Write tests citing REQ-11-1..REQ-11-7: shared schema tests (boundaries 1/2/100/101 characters, `lat` 90 / 90.0001, `lng` -180 / -180.0001, UUID, `lang`, `placeId` 255/256); `fake-map.provider.test.ts` updated to the new port (the old `searchPlaces` cases move to `autocompletePlaces`); `google-map.provider.test.ts` with a stubbed `fetch` (exact URL, headers, body and field mask of REQ-11-7, mapping, query predictions skipped, 404 / 400 `INVALID_ARGUMENT` to `null`, 500 / 429 / 403 / thrown `fetch` to `MapProviderError`, abort at 5000 ms and success at 4999 ms with fake timers, no key in the error); `map-provider.module.test.ts` and `env.schema.test.ts` for REQ-11-6; `places.service.test.ts` (limit 5, error mapping, body of `PLACE_NOT_FOUND` and `MAP_PROVIDER_UNAVAILABLE`); `apps/api/test/places.e2e.test.ts` booting `AppModule` through `setupApp()` for REQ-11-1..REQ-11-5 (guest token, 400 cases with 0 provider calls, 401 cases, 404, 502 with an overridden failing provider, 0 calls to `places.googleapis.com` with the default provider); web `place.service.test.ts`. Verify every new test fails at an assertion or at `not implemented`, and paste the red vitest summary below.
- [ ] 3.2 Browser e2e `apps/web/test/e2e/place-search.spec.ts` (REQ-11-1, REQ-11-3, REQ-11-4) with `test`/`expect` from `support/fixtures.ts`: happy path (open `/map`, type "cầu" in the combobox "Tìm địa điểm", pick the option "Cầu Rồng", the region "Địa điểm đã chọn" shows "Cầu Rồng" and "Đường Nguyễn Văn Linh, Hải Châu, Đà Nẵng"); failure (the `/places/autocomplete` call is fulfilled with `502 MAP_PROVIDER_UNAVAILABLE` by `page.route`, the alert "Không tải được địa điểm. Vui lòng thử lại." shows, then after `page.unroute` the "Thử lại" button brings the option "Cầu Rồng"). Verify both fail at an assertion and paste the red Playwright summary below.
- [ ] 3.3 Commit (`test(places): REQ-11-1..REQ-11-7 failing tests`) with test files and this `tasks.md` only; do not push.

Red summary (vitest):

```
(pasted by the test-writer)
```

Red summary (Playwright):

```
(pasted by the test-writer)
```

## 4. Implementation (implementer subagent, source files only)

- [ ] 4.1 `FakeMapProvider.autocompletePlaces` / `getPlace`, `MAP_PROVIDER` start-up rules in `env.schema.ts`, `MapProviderModule` factory; verify `fake-map.provider.test.ts`, `map-provider.module.test.ts` and `env.schema.test.ts` are green.
- [ ] 4.2 `GoogleMapProvider` (`fetch`, `AbortSignal.timeout(5000)`, field masks, status mapping); verify `google-map.provider.test.ts` is green.
- [ ] 4.3 `PlacesService`, `placeError()`, `PlacesController`; verify `pnpm --filter @travel/api test` is green, including `places.e2e.test.ts`, and that `/docs` lists both endpoints with Bearer auth.
- [ ] 4.4 Web: `PlaceService`, `PlaceSearch` (300 ms debounce, session token per search, retry), `SelectedPlace`, `TravelMap` marker and pan to zoom 16; verify `pnpm --filter @travel/web test` and `pnpm test:e2e` are green.
- [ ] 4.5 Docs: `CLAUDE.md` Boundaries line and `.claude/rules/api.md` mention `MAP_PROVIDER=google` as the switch; verify `pnpm format` leaves no diff.
- [ ] 4.6 Commit each step (`feat(places): ...`, `docs(places): ...`) with source files only; verify `pnpm lint && pnpm typecheck && pnpm test` is green before pushing.

## 5. Review and gates

- [ ] 5.1 Manual check with the real provider (the user sets `MAP_PROVIDER=google` and the dev keys in their local env files): on `/map`, typing "cà phê Đà Lạt" lists Google places, picking one pans the map and pins a marker; the browser network tab shows calls only to the api and to Maps JavaScript, none to `places.googleapis.com`.
- [ ] 5.2 Bundle check: after `pnpm --filter @travel/web build`, searching `apps/web/.next` for `places.googleapis.com`, `X-Goog-Api-Key` and `GOOGLE_MAPS_API_KEY` finds 0 matches.
- [ ] 5.3 Run the `reviewer` subagent on the branch and fix every blocking finding.
- [ ] 5.4 Run `pnpm spec:check`, `pnpm test:e2e` and `pnpm test:mutation` for `packages/shared` and `apps/api`; verify every mutation score is at least 70%.
- [ ] 5.5 Open the PR with `.github/pull_request_template.md`, `Closes #11`, labels `type: feature`, `priority: p1 high`, `status: in review` (issue #11 to `status: in review` too); add `claude-review` and answer or fix every comment; verify CI is green.

## Workflow follow-up

- Run `/openspec-archive-change add-place-search`; verify `openspec/specs/places/spec.md` holds REQ-11-1..REQ-11-7 and `pnpm spec:check` passes.
