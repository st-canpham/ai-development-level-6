## Why

The owner tested the create form of #46 and asked for three corrections before the merge. The box "Bạn muốn đi đâu?" lists any place (typing "đà lạt" gives wards and shops), while a trip starts from a city, as on Wanderlog. The list of suggestions grows inside the form and pushes the box up. The date fields are the browser's own `<input type="date">`, not styled like the rest of the app.

Spec tier: **Full** (4 requirements, api + shared + web, one new dependency).

## What Changes

- `GET /places/autocomplete` takes an optional `type=city`: the answer then holds only provinces, centrally-run cities, and cities and towns of district level. Without `type` nothing changes.
- VietMap adapter: a city search sends `layers=CITY,DIST` and `display_type=2` (the 3-level address, where "Thành phố Đà Lạt" still exists) and drops districts that are not a "Thành phố" or a "Thị xã". VietMap adds unrelated cities after a real match ("đà lạt" also answers Long Xuyên, Vũng Tàu, Bạc Liêu, Bắc Giang), so after the first item only items whose name holds the typed text are kept. Checked against VietMap on 2026-12-23: "đà lạt", "hội an", "sa pa", "nha trang", "phú quốc" each give the city first, and its reference resolves to coordinates.
- Fake map provider: 4 fixed cities for tests and local dev.
- web: the destination box of the home page searches with `type=city` and shows the suggestions in a shadcn popover laid over the page. "Ngày đi" and "Ngày về" (home page) and "Ngày đi" (edit form) become shadcn date pickers (popover + calendar) with a button to clear the date.
- New web dependency: `react-day-picker` (through `ui:add calendar`), and `popover` from the `radix-ui` package already installed.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `places`: adds REQ-46-8 (city suggestions) and REQ-46-9 (VietMap city search); REQ-11-7 now describes the call without `type`.
- `trips`: adds REQ-46-10 (the destination box offers cities, list over the page) and REQ-46-11 (dates picked in a calendar).

## Impact

- **packages/shared**: `PlaceAutocompleteQuerySchema` gains `type`.
- **apps/api**: map port input, VietMap and fake adapters, places service and controller. No new error code, no new env variable, no table change.
- **apps/web**: `DestinationCombobox`, `useDestinationSearch`, `PlaceService`, `CreateTripFormView`, `TripEditForm`, new `ui/popover`, `ui/calendar` and a shared `DatePicker`; texts in `messages/vi` and `messages/en`.
- **VietMap cost**: unchanged, one Autocomplete call per search.

## Out of scope

- Refusing a `destinationPlaceId` that is not a city in `POST /trips`: the api still accepts any place reference; only the suggestions are limited.
- Districts named "Quận" or "Huyện" as destinations (Côn Đảo, Mộc Châu), and names of the 34 provinces after the 2025 merger: the city search uses the names before it.
- City search on `/map`, a date range picker with one calendar for both dates, typing a date by hand.

## Unchanged behavior

- The place search of `/map` and `GET /places/autocomplete` without `type` (REQ-11-1 to REQ-11-6).
- Every trips endpoint and its validation (REQ-46-1 to REQ-46-7): dates stay `YYYY-MM-DD` from `2000-01-01` to `2100-12-31`, and only the place reference of a destination is stored.
- "Số ngày" is shown while no valid date range is set, and "N ngày" when it is.
