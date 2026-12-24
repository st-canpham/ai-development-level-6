## Context

- Follows the owner's test of PR #51. The suggestions of the home page come from the place search of #11, which lists every kind of place.
- VietMap Autocomplete v4 takes `layers` (`POI`, `ADDRESS`, `VILLAGE`, `WARD`, `DIST`, `CITY`, `STREET`). Its docs do not say what each layer returns, so it was probed on 2026-12-23 through the local api.

| Probe (text "đà lạt") | Answer |
| --- | --- |
| `layers=CITY`, `display_type=1` | nothing: after the merger Đà Lạt is no administrative unit |
| `layers=CITY,DIST`, `display_type=2` | "Thành phố Đà Lạt, Tỉnh Lâm Đồng" first, then 4 unrelated "Quận" items |
| `layers=WARD`, `display_type=1` | 5 wards named "... - Đà Lạt" |

Each item's first `boundaries` entry describes the item itself: `type` 0 province, 1 district, 2 ward, with a `prefix` ("Tỉnh", "Thành phố", "Thị xã", "Quận", "Huyện").

## Goals / Non-Goals

- Goals: city suggestions in the destination box; a list that does not move the form; shadcn date pickers.
- Non-Goals: validating the destination in `POST /trips`; cities on `/map`.

## Design at a glance

| Topic | Choice | Rejected |
| --- | --- | --- |
| Api shape | Optional `type=city` on `GET /places/autocomplete` | A new endpoint `/places/cities`: same input, same answer, twice the guards and docs |
| What a city is | Province or centrally-run city, and district-level "Thành phố" or "Thị xã", by the names before the merger | Only the 34 new provinces: "đà lạt", "hội an", "sa pa" find nothing. Every district: "Quận" and "Huyện" items crowd the list |
| VietMap call | One call, `layers=CITY,DIST`, `display_type=2`, filtered by the first boundary | Two calls (new provinces + old districts): 2 transactions per search |
| Unrelated items VietMap adds (4 fixed "Quận", or 4 fixed cities such as "Thành phố Long Xuyên" after a real match) | The boundary filter, then: keep the first item, and later items only when their name holds the text (lower case, no diacritics) | Keeping all: "đà lạt" lists Long Xuyên and Bạc Liêu. Matching every item: drops "sài gòn" → "Thành phố Hồ Chí Minh" |
| Destination check on create | None: any place reference is accepted | A check from Place v4 fields: every trips test and scenario uses "Cầu Rồng", and the rule is about the suggestions |
| Suggestion list | shadcn `Popover` anchored to the box, as wide as the box | The list inside the form (today): it moves the form |
| Date fields | shadcn `Popover` + `Calendar`, one per field, with a clear button | Native `<input type="date">`: browser styling. A range calendar: one more interaction model |

```mermaid
flowchart LR
  W[web home form] -->|autocomplete type=city| C[PlacesController]
  M[web map search] -->|autocomplete| C
  C --> S[PlacesService]
  S --> P{{MAP_PROVIDER port}}
  P --> V[VietMap adapter]
  P -.-> F[Fake adapter<br/>4 fixed cities]
  V -->|layers CITY,DIST<br/>display_type 2| X[(VietMap Autocomplete v4)]
```

```mermaid
flowchart TD
  A[VietMap item] --> B{first boundary}
  B -->|missing| D[drop]
  B -->|type 0| K[keep]
  B -->|type 2| D
  B -->|type 1| E{prefix}
  E -->|Thành phố or Thị xã| K
  E -->|other| D
  K --> L[first 5 kept items]
```

```mermaid
sequenceDiagram
  participant U as Person
  participant W as Web
  participant A as Api
  U->>W: types "đà lạt"
  W->>A: GET /places/autocomplete q, lat, lng, type=city
  alt type valid
    A-->>W: 200 suggestions
    W-->>U: popover list under the box
  else type not city
    A-->>W: 400
  end
  U->>W: picks "Thành phố Đà Lạt"
  W->>A: POST /trips destinationPlaceId, dayCount
  A-->>W: 201 trip
```

## Endpoint

| Endpoint | Auth | Success | Errors |
| --- | --- | --- | --- |
| `GET /places/autocomplete?q&lat&lng[&type=city]` | access token | `200 { suggestions }` | `400` (bad `q`, `lat`, `lng` or `type`), `401`, `502 MAP_PROVIDER_UNAVAILABLE` |

## Fake cities

| `placeId` | Name | Address | Location |
| --- | --- | --- | --- |
| `fake-thanh-pho-da-lat` | Thành phố Đà Lạt | Thành phố Đà Lạt, Tỉnh Lâm Đồng | 11.9521, 108.4458 |
| `fake-thanh-pho-da-nang` | Thành phố Đà Nẵng | Thành phố Đà Nẵng | 16.0771, 108.2232 |
| `fake-thanh-pho-hoi-an` | Thành phố Hội An | Thành phố Hội An, Tỉnh Quảng Nam | 15.8795, 108.3326 |
| `fake-tinh-lam-dong` | Tỉnh Lâm Đồng | Tỉnh Lâm Đồng | 11.9360, 108.4431 |

A city search of the fake adapter matches these 4 only; a search without `type` matches the other fixed places only, as today. `getPlace` knows both.

## Web UI contract

| Where | Element | Role and name |
| --- | --- | --- |
| `/` | destination box | combobox "Bạn muốn đi đâu?" (unchanged) |
| `/` | suggestions | listbox in a popover, options "name" + "address", then "Dữ liệu địa điểm từ VietMap"; "Không tìm thấy địa điểm" when empty |
| `/`, edit form | date field | button named by its label ("Ngày đi (không bắt buộc)", "Ngày về (không bắt buộc)"), text "Chọn ngày" or the date as `dd/MM/yyyy` |
| `/`, edit form | calendar | dialog holding a grid of days; buttons "Tháng trước" and "Tháng sau"; days outside the allowed range are disabled |
| `/`, edit form | clear | button "Xoá ngày đi", "Xoá ngày về", shown only when the field has a date |

## Risks

| Risk | Mitigation |
| --- | --- |
| `layers` behaviour is not documented by VietMap and may change | The filter reads only `boundaries[0]`; an item without it is dropped, so a change gives an empty list, not wrong places. Adapter tests pin the request |
| Names before the merger ("Tỉnh Quảng Nam") differ from today's official units | Accepted by the owner: these are the names travellers use |
| A calendar from 2000 to 2100 needs many clicks for a far date | Month and year dropdowns of the shadcn calendar (`captionLayout="dropdown"`) |
| The edit form can no longer produce a date out of range | Its "Ngày đi không hợp lệ." e2e is replaced by the disabled-day scenario; the api check of REQ-46-2 stays |
| `react-day-picker` under the 21-day release-age rule | `ui:add` installs a caret range; pnpm picks a release old enough, never an exclusion |

## Decisions (details)

- **`type`, not a new endpoint.** The port input gains `type?: 'city'`; the schema accepts only `city`, so an unknown value is a `400` before the provider.
- **Old names, one call.** `display_type=2` is the only format where tourist cities exist as units. `CITY` then returns the provinces before the merger, which keeps one naming system in the list.
- **Prefix letter case.** VietMap writes "Thành phố" in the 3-level format and "Thành Phố" in the 2-level one, so the adapter compares the prefix trimmed and in lower case; the spec names the spelling of the 3-level format.
- **Name matching after the first item.** Seen on 2026-12-23: "đà lạt", "nha trang" and "phú quốc" each answer the city, then the same 4 unrelated cities; "xyzqw" and "cầu rồng" answer nothing. So the first kept item is trusted (it may be an alias), and the rest must hold the text. "đ" compares as "d".
- **The guest notice moves the page, the list does not.** The first search starts the guest session and its notice "Đăng nhập để lưu" appears above the page (REQ-13-1), which shifts the centred form once. That is outside this change; the scenario measures with the notice already shown.
- **Dates stay strings.** The picker turns the picked day into `YYYY-MM-DD` with local calendar fields (no time zone shift) and the forms keep their Zod schemas. The return date's calendar disables days before the start date; day count rules are unchanged.
- **Popover width.** The list takes the width of the box (`--radix-popover-trigger-width`) and keeps focus in the input so typing continues.
