## 1. Spec

- [x] 1.1 Commit the proposal, design, delta specs and tasks; `pnpm exec openspec validate trips-city-destination --strict` passes.

## 2. Stub commit (source files only)

- [x] 2.1 shared: `PlaceAutocompleteQuerySchema.type` (optional, `city`). api: `AutocompletePlacesInput.type`, passed from controller to service to port; the VietMap and fake adapters throw `not implemented` for a city search; the 4 fake cities are known to `getPlace`.
- [x] 2.2 web UI contract: `pnpm --filter @travel/web ui:add popover calendar`; a shared `DatePicker` shell (button named by its label, "Chọn ngày", clear button) and the popover list of `DestinationCombobox`, with the i18n keys in `messages/vi` and `messages/en`; behaviour left for 4.x. `pnpm lint && pnpm typecheck` pass.

## 3. Red tests (test-writer subagent, test files only)

- [x] 3.1 Unit: shared schema (REQ-46-8), places service and api e2e (REQ-46-8), VietMap adapter request and filter (REQ-46-9, REQ-11-7 unchanged), fake adapter (REQ-46-8), web `PlaceService` sends `type`.
- [x] 3.2 Browser e2e in `apps/web/test/e2e/trips.spec.ts`: REQ-46-10 (city option, list does not move the form, "cầu rồng" finds nothing) and REQ-46-11 (pick both dates, return date before start disabled, clear, edit form); the existing trips flows pick "Thành phố Đà Lạt" and use the calendar. Paste the red vitest and Playwright summaries here.

### Red summary (2026-12-23)

`pnpm typecheck`, `pnpm lint` and `pnpm spec:check` pass with the tests in place.

**vitest, `@travel/api`** (`places.service.test.ts`, `fake-map.provider.test.ts`, `vietmap-map.provider.test.ts`, `test/places.e2e.test.ts`): 41 failed, 152 passed. Every failure is the `not implemented` throw of a city search, or an assertion on its effect.

| Group | Failed | First message |
| --- | --- | --- |
| `test/places.e2e.test.ts` REQ-46-8 city suggestions: "đà lạt", "đà nẵng", "cầu rồng" with `type=city`; 401 then guest and Google user | 4 | `AssertionError: expected 500 to be 200` |
| `test/places.e2e.test.ts` REQ-46-9 VietMap city search: request parameters, 5 mixed items, no boundaries / `[]` / ward, 10 items, exactly 5 and 4 kept | 5 | `AssertionError: expected 500 to be 200` |
| `fake-map.provider.test.ts` REQ-46-8 `autocompletePlaces` with type "city": "đà lạt", "đà nẵng", "cầu rồng", "  THÀNH PHỐ  ", "lâm đồng", built without cities | 6 | `Error: not implemented` |
| `vietmap-map.provider.test.ts` REQ-46-9 city request: exact parameters, 5000 ms timeout, HTTP 500 / 423 / JSON object | 5 | `Error: not implemented`; `expected Error: not implemented to be an instance of MapProviderError` |
| `vietmap-map.provider.test.ts` REQ-46-9 city filter: spec scenario of 5 items, mapping, 11 dropped shapes, the 3 dropped together, 5 kept shapes, missing `ref_id`/`name`, 10 items | 21 | `AssertionError: promise rejected "Error: not implemented" instead of resolving` |

**Playwright** (`pnpm test:e2e -- test/e2e/trips.spec.ts`; the run takes every spec file): 19 failed, 21 passed. The 19 are all in `trips.spec.ts`, each at an `expect` on a missing element; both servers started. Auth, map and place-search specs pass.

| Group | Failed | First message |
| --- | --- | --- |
| REQ-46-10 typing "đà lạt" (request, 1 option, attribution); the list does not move the form | 2 | `expect(locator).toBeVisible()` failed, `getByRole('option', { name: 'Thành phố Đà Lạt', exact: true })`: element(s) not found |
| REQ-46-10 "cầu rồng" finds nothing | 1 | `expect(locator).toBeVisible()` failed, `getByText('Không tìm thấy địa điểm', { exact: true })`: element(s) not found |
| REQ-46-11 return date before the start date is disabled | 1 | `expect(locator).toBeVisible()` failed, `getByRole('button', { name: 'Ngày đi (không bắt buộc)', exact: true })`: element(s) not found |
| REQ-46-11 both dates on the home page, clearing a date, start date in the edit form, the edit calendar offers 2000 to 2100 only | 4 | option "Thành phố Đà Lạt" not found (each picks the city first) |
| Existing flows moved to the city and the calendar (REQ-46-1, -2, -3, -4, -5, -7, and the first one now also REQ-46-10) | 11 | option "Thành phố Đà Lạt" not found |

**Green by design** (the stub commit already holds the behaviour, or the behaviour is unchanged):

- `packages/shared` `places.schema.test.ts` REQ-46-8 (11 tests): the stub holds the whole schema (`type` absent, `city`, refused values).
- `apps/web` `place.service.test.ts` REQ-46-10 (3 tests): `PlaceAutocompleteQuery` already carries `type` and the service sends the query as it is.
- api: `places.service.test.ts` REQ-46-8 (6 tests, the stub passes `type` to the port); `FAKE_CITIES` data, search without a type and `getPlace` of the fake adapter; `400` for `type=street`, `type=`, `type=City`, `type=cities` and `type` given twice; `GET /places/fake-thanh-pho-da-lat`; searches without `type` (REQ-11-7 unchanged, exactly `display_type=1`, no `layers`).
- Playwright: "REQ-46-3: /trips/3f2b... shows Không tìm thấy chuyến đi." (no form in it).

### Notes for the implementer (contracts the tests pin)

- **Web service**: `PlaceService.autocomplete({ q, lat, lng, type: 'city' }, signal?)`, the first argument being `PlaceAutocompleteQuery` of `@travel/shared`: no new method and no new parameter. `useDestinationSearch` adds `type: 'city'`; the search of `/map` sends no `type`.
- **Fake adapter**: a city search matches `cities` by name only (trimmed, lower case), in the order given: "lâm đồng" finds `fake-tinh-lam-dong`, not the city whose address holds it. Built without cities it answers `[]`.
- **VietMap adapter**: returns every kept item in order (10 items with 6 provinces give 6); the service cuts to 5. A city call keeps the 5000 ms timeout and the `MapProviderError` rules of REQ-11-4. Prefixes are compared as written in the spec ("Thành phố", "Thị xã"); `type` 0 is kept whatever its prefix; a first boundary without `type`, with another `type`, or a `boundaries` that is not a list is dropped. An item still needs `ref_id` and `name`.
- **Destination list**: one `listbox`; the option is named by the city (`getByRole('option', { name: 'Thành phố Đà Lạt', exact: true })`) and described by its address (`aria-describedby`, as `PlaceSuggestionOptions` does today). After a pick there is no `option` left on the page and the box holds the city name. On 1280 by 900 the option's top edge is at or under the bottom edge of the box. Typing without picking, then filling "Số ngày" and pressing the submit button must still work: the open list may not cover the button.
- **Date field**: `getByRole('button', { name: <label>, exact: true })` with the text "Chọn ngày" or `dd/MM/yyyy` (so the visible text is not part of its name: keep `aria-label`). The calendar is `getByRole('dialog', { name: <label>, exact: true })` and is gone from the page after a pick or Escape.
- **Calendar**: comboboxes "Chọn năm" (options exactly "2000" to "2100", on the home page and in the edit form, so `min="2000-01-01"` and `max="2100-12-31"` are passed; without them react-day-picker offers the last 100 years only) and "Chọn tháng" (values `0` to `11`); day buttons matched by `/ngày 15 tháng 01 năm 2027/`; buttons "Tháng trước" and "Tháng sau", disabled on January 2000 and December 2100.
- **Return date**: with a start date of 15/01/2027 the days 1 and 14 January 2027 are disabled, 15 and 16 are enabled, and the tests still select the year 2027 and the month `0` in its dropdowns.
- **Clear**: "Xoá ngày đi" and "Xoá ngày về" exist only while their field has a date; clearing one leaves the other.
- **Edit form**: only the picked date is sent, `PATCH { "startDate": "2027-01-15" }`; opened again, the form shows "15/01/2027" and "Xoá ngày đi".
- The e2e "Ngày đi không hợp lệ." of the edit form (typed 01/01/0001) is replaced by "the calendar of the edit form offers the years 2000 to 2100 only" (design, risk table). The i18n key `startDateInvalid` has no e2e any more; the api check of REQ-46-2 keeps its tests.

## 4. Green (implementer subagent, source files only)

- [x] 4.1 api and shared: city search in both adapters.
- [x] 4.2 web: destination popover and date pickers in the create and edit forms.

## 4b. Corrections found in the green step

- [x] 4b.1 Spec: REQ-46-9 keeps the first item and later items whose name holds the text (VietMap adds unrelated cities after a match); the REQ-46-10 layout scenario measures with the guest notice already shown.
- [x] 4b.2 Tests (test-writer, test files only): the new REQ-46-9 scenarios in the VietMap adapter test and the api e2e; the layout e2e takes its first measure after the guest notice is shown. Paste the red summary here.

### Red summary of 4b.2 (2026-12-23)

Run with the uncommitted green code of 4.1 and 4.2 in the working tree (the adapter has the boundary rule, not the name rule). `pnpm typecheck` and `pnpm lint` pass.

**vitest, `@travel/api`** (`pnpm --filter @travel/api exec vitest run src/providers/map test/places.e2e.test.ts`): 18 failed, 178 passed. Every failure is an assertion on a later item that the name rule drops.

| Group | Failed | First message |
| --- | --- | --- |
| `vietmap-map.provider.test.ts` REQ-46-9 city name rule, the 3 spec scenarios: "đà lạt" with Long Xuyên, Vũng Tàu, Bạc Liêu, Bắc Giang; "vung tau"; "sài gòn" | 3 | `AssertionError: expected [ { …(3) }, { …(3) }, { …(3) }, …(2) ] to deeply equal [ { …(3) } ]` |
| `vietmap-map.provider.test.ts` REQ-46-9 the text "da lat", "ĐÀ LẠT", "  đà lạt  ", "Da Lat", "đa lat", "à lạ" keeps "Thành phố Đà Lạt" as a later item and drops "Thành phố Long Xuyên" | 6 | `AssertionError: expected [ { …(3) }, { …(3) }, { …(3) } ] to deeply equal [ { …(3) }, { …(3) } ]` |
| `vietmap-map.provider.test.ts` REQ-46-9 a later item named "Thanh pho Da Lat"; a first item dropped by the boundary rule; a "Quận" whose name holds the text; the text in the address only; items 1, 3 and 4 of 4 | 5 | `AssertionError: expected [ { …(3) }, { …(3) }, { …(3) } ] to deeply equal [ { …(3) }, { …(3) } ]` |
| `test/places.e2e.test.ts` REQ-46-9: the 5 mixed items with q "sa pa"; q "đà lạt", "vung tau" and "sài gòn" | 4 | `AssertionError: expected { suggestions: [ { …(3) }, …(2) ] } to deeply equal { suggestions: [ { …(3) }, { …(3) } ] }` |

**Playwright** (`pnpm test:e2e`): 40 passed, 0 failed. The layout scenario of REQ-46-10 is green: it measures with the notice "Đăng nhập để lưu" shown and the list closed, then with the list open.

**Green by design** (the boundary rule is in the working tree; these tests only got a text their names hold):

- Adapter: the scenario of 5 mixed items with the text "a"; 10 items with "Tỉnh A" to "Tỉnh F" and the text "tỉnh"; a missing `ref_id` or `name` with the text "tỉnh"; the single-item tests (a first item is kept whatever its name).
- api e2e: q "tỉnh" with 10 items, and with exactly 5 and 4 provinces.

**Notes for the implementer and the spec owner**

- The text is trimmed, put in lower case and stripped of diacritics before the comparison, and so is the name; "đ" compares as "d" in both. Only `name` is compared, never `address`.
- "The first" is the first item the boundary rule keeps, not the first of the answer.
- Not pinned by a test: whether an item with a kept boundary but no `ref_id` or `name` counts as "the first". The tests use a text every name holds.
- The scenario "Districts that are not cities are dropped" uses `q` `a`, which the endpoint refuses (`q` needs 2 characters). It runs as written in the adapter unit test; the api e2e uses the same 5 items with `q` `sa pa` and expects "Thành phố Đà Lạt" and "Thị xã Sa Pa".
- [x] 4b.3 Green (implementer, source only): the name rule in the VietMap adapter; all gates pass.

## 5. Review and gates

- [x] 5.1 `pnpm lint && pnpm typecheck && pnpm test`, `pnpm spec:check`, `pnpm test:e2e` (no mutation run: the owner removed mutation testing).
- [x] 5.2 Manual check with the real VietMap provider (2026-12-23, local api and headless Chromium): city searches answer "đà lạt" → Thành phố Đà Lạt; "nha trang", "phú quốc", "hội an" → that city alone; "sài gòn" → Thành phố Hồ Chí Minh; "vung tau" → Tỉnh Bà Rịa-Vũng Tàu, Thành phố Vũng Tàu; "cầu rồng" and "xyzqw" → nothing; "sapa" and "quảng" → nothing (VietMap's own matching). On `/`, "đà nẵng" lists "Thành phố Đà Nẵng" in a list under the box, the heading and the box stay in place, and "Ngày đi" opens the calendar. Picking dates and the edit form were checked by browser e2e only.
- [x] 5.3 `reviewer` subagent: no blocking issue. Done from its notes: the name rule in the proposal, the prefix letter case in the design. Left open, listed in the PR: the list can open after focus left the box; a screen reader does not hear the picked date; a return date before a changed start date shows until submit; one e2e (REQ-46-3 reload with a 503 restore) failed once in one run.
- [ ] 5.4 Update the description of PR #51, add `claude-review`, CI green.
- [ ] 5.5 Archive with `/openspec-archive-change trips-city-destination` before the merge.
