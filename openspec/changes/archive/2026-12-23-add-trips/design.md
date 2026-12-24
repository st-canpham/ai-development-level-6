## Context

- `main` has guest and Google sessions (`auth`), the VietMap map (`map`) and place search (`places`). Nothing a person makes is stored yet.
- `add-guest-and-google-sign-in` prepared owned data: `assertOwned()` answers `404 RESOURCE_NOT_FOUND` for a missing or foreign row (REQ-13-7), and `OWNED_RESOURCE_TRANSFERS` is an empty list of transfers that the guest merge runs inside its transaction (REQ-13-3).
- The owner wants the start of a plan to look like Wanderlog: the home page asks for a destination and optional dates. The destination is picked from the place search of #11.
- Epic #45 builds the itinerary in four steps: trips (#46, this change), places per day (#47), the trip on the map (#48), reordering (#49).

## Goals / Non-Goals

**Goals**

- A person, guest or signed in, creates, lists, opens, changes and deletes their own trips through the HTTP API and the web app.
- A guest keeps its trips when it signs in with Google.
- The trip shape is ready for #47 to attach stops to a day number.

**Non-Goals**

- Stops, the map of a trip, sharing, paging, trip limits (see the proposal's Out of scope).

## Design at a glance

| Topic | Choice | Rejected |
| --- | --- | --- |
| Destination | The client sends `destinationPlaceId`; the api checks it with one `getPlace` and stores only that `ref_id`. Each response reads name, address and location from the `MAP_PROVIDER` port again | Storing name, address and coordinates: VietMap's terms on storing place data are not confirmed in writing (rule in `CLAUDE.md`, raised in the review of PR #51). Name and coordinates sent by the client: made-up data |
| Trip name | Optional and `null` until the person names the trip; the web shows the destination's name in its place | Default name copied from the destination: that stores VietMap's text. Required name: one more box before the plan starts |
| Dates on the wire | `startDate` and `dayCount`; the web turns "Ngày đi" and "Ngày về" into them | `endDate` in the API: two fields that can disagree with `dayCount` |
| Days of a trip | A number `dayCount` on the trip; day `n` is 1 to `dayCount` | A `trip_days` table: rows to keep in step with the number, nothing to store on a day yet |
| Start date | Optional `date` column, `YYYY-MM-DD` on the wire | Required date: a person plans before fixing dates. Timestamp: a trip day has no time zone |
| Owner | `owner_id` to `users.id`, guest or user alike | Separate guest storage in the browser: lost on another device, second code path |
| Foreign or missing trip | `404 RESOURCE_NOT_FOUND` through `assertOwned()`; malformed id too | `403`: tells a stranger that the id exists. `400` for a malformed id: a third answer to tell apart |
| Guest sign-in | Trips register an `OwnedResourceTransfer` (`UPDATE trips SET owner_id`) | Copy trips to the user: new ids, broken links |
| Module cycle | `TripsDataModule` (repository and transfer, no auth import) used by `AuthModule` and `TripsModule` | `forwardRef` between `AuthModule` and `TripsModule` |
| Update | `PATCH` with any of the three fields, at least one | `PUT` of the whole trip: the client must resend fields it did not change |
| Delete | Hard delete, `204` | Soft delete: no restore feature asks for it |
| List order | `created_at` descending, then `id` | `updated_at`: the list reshuffles on every rename |
| Limits | `name` 1 to 100 characters after trimming, `dayCount` 1 to 30, as constants in `@travel/shared` | Limits written in the api and the web form separately |
| Day labels on the web | Computed in the page from `startDate` and the day number | Stored labels |

### Components

```mermaid
flowchart LR
  subgraph web[apps/web]
    HP["/ home page<br/>create form"]
    PS[PlaceService<br/>suggestions]
    TP["/trips page"]
    TD["/trips/[tripId] page"]
    TS[TripService]
  end
  subgraph api[apps/api]
    G[AccessTokenGuard]
    TC[TripsController]
    TSV[TripsService]
    AS[AuthService<br/>guest merge]
    subgraph data[TripsDataModule]
      TR[(TripRepository port)]
      TT[TripsTransfer]
    end
  end
  DB[(PostgreSQL<br/>trips)]
  MEM[InMemoryTripRepository]
  MP[MAP_PROVIDER port<br/>fake or VietMap]
  HP --> PS
  HP --> TS
  TP --> TS
  TSV -->|getPlace| MP
  TD --> TS
  TS -->|Bearer token| G --> TC --> TSV --> TR
  AS --> TT --> TR
  TR --> DB
  TR -.unit tests.-> MEM
```

### Data model

```mermaid
erDiagram
  users ||--o{ trips : owns
  trips {
    uuid id PK
    uuid owner_id FK "users.id, on delete cascade"
    text name "nullable, 1 to 100 characters"
    text destination_ref_id "VietMap ref_id, the only VietMap data"
    smallint day_count "1 to 30"
    date start_date "nullable"
    timestamptz created_at
    timestamptz updated_at
  }
```

Index `trips_owner_id_created_at_idx` on (`owner_id`, `created_at`). A database check keeps `day_count` between 1 and 30.

## Flows

### 1. Create and open a trip (REQ-46-1, REQ-46-2, REQ-46-6)

```mermaid
sequenceDiagram
  participant W as Web
  participant A as api
  participant D as trips table
  participant M as MAP_PROVIDER
  W->>A: GET /places/autocomplete q
  A-->>W: suggestions
  W->>A: POST /trips destinationPlaceId, dayCount
  alt no valid token
    A-->>W: 401 AUTH_REQUIRED
  else body invalid
    A-->>W: 400, provider not called
  else valid
    A->>M: getPlace placeId
    alt place unknown
      A-->>W: 404 PLACE_NOT_FOUND
    else provider fails
      A-->>W: 502 MAP_PROVIDER_UNAVAILABLE
    else place found
      A->>D: insert owner_id = caller
      A-->>W: 201 trip
    end
    W->>W: go to /trips/id
    W->>A: GET /trips/id
    A-->>W: 200 trip
  end
```

### 2. Outcome of a request on one trip (REQ-46-3 to REQ-46-6)

```mermaid
flowchart TD
  S[GET, PATCH or DELETE<br/>/trips/:tripId] --> T{valid access token?}
  T -- no --> E401[401 auth error code]
  T -- yes --> U{tripId is a UUID?}
  U -- no --> E404[404 RESOURCE_NOT_FOUND]
  U -- yes --> O{trip exists and<br/>caller owns it?}
  O -- no --> E404
  O -- yes --> M{method}
  M -- GET --> R200[200 trip]
  M -- DELETE --> R204[204]
  M -- PATCH --> V{body valid?}
  V -- no --> E400[400, nothing stored]
  V -- yes --> P200[200 changed trip]
```

Ownership is checked before the `PATCH` body, so a stranger sending an invalid body learns nothing about the trip.

### 3. Guest signs in (REQ-46-7, REQ-13-3)

```mermaid
sequenceDiagram
  participant W as Web
  participant A as AuthService
  participant T as TripsTransfer
  participant D as database
  W->>A: POST /auth/google with guest token
  alt Google account is new
    A->>D: guest row becomes role user
    Note over D: trips keep owner_id
  else Google account has a user U1
    A->>D: begin transaction
    A->>T: transfer guest to U1
    T->>D: UPDATE trips SET owner_id = U1
    A->>D: delete guest, commit
  end
  A-->>W: 200 user and tokens
```

The transfer runs before the guest row is deleted, inside the same transaction, so the cascade on `owner_id` never removes a transferred trip.

## Endpoints and error codes

| Endpoint | Auth | Success | Errors |
| --- | --- | --- | --- |
| `POST /trips` | access token (guest allowed) | `201` trip | `400`, `401`, `404 PLACE_NOT_FOUND`, `502 MAP_PROVIDER_UNAVAILABLE` |
| `GET /trips` | access token | `200` `{ trips }` | `401` |
| `GET /trips/:tripId` | access token, owner | `200` trip | `401`, `404 RESOURCE_NOT_FOUND` |
| `PATCH /trips/:tripId` | access token, owner | `200` trip | `400`, `401`, `404 RESOURCE_NOT_FOUND` |
| `DELETE /trips/:tripId` | access token, owner | `204` | `401`, `404 RESOURCE_NOT_FOUND` |

No new error code and no new env variable. Every success answer that carries a trip reads its destination from the map provider (one `getPlace` per trip); a failed read gives `destination: null`, never an error, except on `POST`, where the place must be found for the trip to be created.

## Shared schemas (`packages/shared/src/schemas/trips.schema.ts`)

| Name | Shape |
| --- | --- |
| `TRIP_NAME_MAX_LENGTH`, `TRIP_DAY_COUNT_MIN`, `TRIP_DAY_COUNT_MAX` | `100`, `1`, `30` |
| `TripSchema` | `id` uuid, `name` (or `null`), `destination` (`name`, `address`, `location`, or `null`), `dayCount`, `startDate` (`YYYY-MM-DD` or `null`), `createdAt`, `updatedAt` |
| `CreateTripRequestSchema` | `destinationPlaceId` (the `placeId` pattern of the places schema), `dayCount`, optional `name` (trimmed), optional `startDate` |
| `UpdateTripRequestSchema` | any of the three, at least one |
| `TripListResponseSchema` | `{ trips: Trip[] }` |
| `TripIdParamSchema` | `tripId` uuid |

## Web UI contract

| Place | Element | Name (vi) |
| --- | --- | --- |
| Header | link to `/trips` | "Chuyến đi" |
| `/` | heading level 1 | "Lên kế hoạch chuyến đi" |
| `/` | destination combobox with suggestions (options: name and address) | "Bạn muốn đi đâu?" |
| `/` | date inputs | "Ngày đi (không bắt buộc)", "Ngày về (không bắt buộc)" |
| `/` | number input, shown unless the two dates form a valid range (its value is ignored once a date is set) | "Số ngày" |
| `/` | text shown when both dates are set | "3 ngày" |
| `/` | submit button | "Bắt đầu lên kế hoạch" |
| `/` | field errors | "Chọn một điểm đến trong danh sách.", "Số ngày từ 1 đến 30.", "Chọn cả ngày đi và ngày về.", "Ngày về không được trước ngày đi.", "Chuyến đi dài tối đa 30 ngày." |
| `/` | suggestion or save error, alert | "Không tải được gợi ý địa điểm.", "Không tạo được chuyến đi.", "Thử lại" |
| `/` | link to the map (kept) | "Mở bản đồ" |
| `/trips` | heading level 1 | "Chuyến đi của tôi" |
| `/trips` | link to `/` | "Tạo chuyến đi" |
| `/trips` | empty state | "Bạn chưa có chuyến đi nào." |
| `/trips` | each trip | a link named with the trip name, else the destination name, else "Chuyến đi chưa đặt tên"; with the destination name when it is known and "3 ngày" |
| `/trips`, `/trips/[tripId]` | load or save error, alert with retry | "Không tải được chuyến đi.", "Không lưu được chuyến đi.", "Thử lại" |
| `/trips/[tripId]` | destination under the heading; when it is `null` | "Cầu Rồng · Phường Hải Châu, Thành phố Đà Nẵng"; "Chưa tải được thông tin điểm đến." |
| `/trips/[tripId]` | edit form fields | "Tên chuyến đi", "Số ngày", "Ngày đi (không bắt buộc)"; errors "Nhập tên chuyến đi (tối đa 100 ký tự).", "Số ngày từ 1 đến 30.", "Ngày đi không hợp lệ." |
| `/trips/[tripId]` | heading level 1 | the trip name, else the destination name, else "Chuyến đi chưa đặt tên" |
| `/trips/[tripId]` | one section per day, heading level 2 | "Ngày 1", or "Ngày 1 · 15/01/2027" with a start date |
| `/trips/[tripId]` | day without places | "Chưa có địa điểm." |
| `/trips/[tripId]` | buttons | "Sửa", "Lưu", "Huỷ", "Xoá chuyến đi" |
| `/trips/[tripId]` | delete confirmation dialog | "Xoá chuyến đi này?", buttons "Xoá", "Huỷ" |
| `/trips/[tripId]` | trip not found | "Không tìm thấy chuyến đi." with a link "Về danh sách chuyến đi" |

After a successful create the web goes to `/trips/<id>`. The three pages start the guest session through `AuthContext` before their first request, as place search does.

## Decisions (details)

- **Only the `ref_id` is stored.** `destinationPlaceId` is the `placeId` of a suggestion. On `POST` the api calls `getPlace` once to refuse a reference the provider does not know (`404`, `502`), stores the reference alone, and answers with the destination it just read. Every later response calls `getPlace` again for each trip in it; the calls of a list run together. No cache: caching VietMap data is under the same unconfirmed terms.
- **A destination that cannot be read is `null`, not an error.** A person must still reach, rename and delete their trips while VietMap is down or after a `ref_id` stops resolving, so reads answer `200` with `destination: null`. The web shows "Chưa tải được thông tin điểm đến." and, for a trip without a name, "Chuyến đi chưa đặt tên".
- **Dates in the form.** "Ngày đi" and "Ngày về" are both set or both empty. With both set, the web sends `startDate` and `dayCount` = days between them plus 1 (15/01 to 17/01 is 3) and hides "Số ngày"; a range over 30 days is refused in the form. With both empty, it sends the number typed in "Số ngày". The api only knows `startDate` and `dayCount`.
- **List ties and delete.** Trips created at the same instant are listed by `id` ascending. After a delete the web goes to `/trips`.
- **A reload never replaces a guest that may still exist.** A page starts a guest session only when the session restore answered "no session" (`401` or no cookie). When the restore fails another way (network error, `5xx`), the page shows its load error with "Thử lại", which restores again; starting a guest there would replace the refresh cookie and orphan the trips of the guest. On the home page the same rule shows "Không tải được gợi ý địa điểm." or "Không tạo được chuyến đi.".
- **Start date range.** `2000-01-01` to `2100-12-31`: PostgreSQL has no year 0, and a date outside this range is a typing mistake. The web shows "Ngày đi không hợp lệ." for it.
- **Unnamed trips in the web.** In the list, the line with the destination name shows only for a trip that has its own name (an unnamed trip already carries it as its title). The edit form of an unnamed trip opens with an empty "Tên chuyến đi"; left empty, the name is not sent and is not an error. Emptying the name of a named trip shows the name error: a `PATCH` cannot clear a name.
- **Changing a trip while the provider fails** answers `200` with `destination: null`, like a read. `POST` stores the `destinationPlaceId` it was given.
- **No default name.** The trip name is the person's own text. An unnamed trip has `name: null`, and the web shows the destination's name as its title.
- **Days are a number, not rows.** Nothing is stored per day in this change. #47 stores stops with a day number; whether a day row is needed is decided there, with its data.
- **Malformed ids answer 404.** `GET /trips/abc` cannot name a trip, so it gets the answer of a trip that does not exist. The param schema is checked in the service path that leads to `assertOwned`, not by the validation pipe that would answer `400`.
- **`TripsDataModule`.** `AuthModule` must know the trips transfer, and `TripsModule` must import `AuthModule` for the guard. A data module without an auth import breaks the cycle and gives both the same repository instance.
- **Limits live in `@travel/shared`.** The api validates with the Zod schema; the web form reuses the same constants for its messages and input attributes, so the numbers exist once.
- **Dates.** `startDate` is checked as a real calendar date (`2027-02-30` is refused) and stored as a PostgreSQL `date`. The web computes the date of day `n` as start date plus `n - 1` days in plain calendar arithmetic and shows it as `dd/MM/yyyy`.
- **Shrinking `dayCount`** is free in this change because a day holds nothing. #47 must decide what happens to the stops of removed days before it lets a day hold any.

## Risks / Trade-offs

| Risk | Mitigation |
| --- | --- |
| Any search result can be a destination, a café as well as a city | Accepted for now: the destination is a label and a map centre; filtering to cities needs a VietMap parameter that is not confirmed |
| Reading costs VietMap transactions: 1 per trip in each response, so a list of N trips costs N on every visit, and an itinerary of #47 will cost one per stop | Accepted by the owner to follow VietMap's terms; 60,000 free transactions. Revisit when VietMap answers in writing: storing or caching would remove the cost |
| A list of N trips waits for N provider calls (5 s timeout each, run together) | A slow provider delays the list by at most the timeout; the trips still come back, with `destination: null` |
| A `ref_id` may stop resolving over time (stability not documented) | The trip stays usable with `destination: null`; ask VietMap with the terms question |
| A guest token used after its guest was merged into an account (a second tab) answers `500` on `POST /trips`: the owner row is gone | Known gap, shared with every future owned resource: the access token of a deleted user stays valid until it expires (15 minutes). To be fixed in `auth`, not here |
| A script creates guests and trips without end | Out of scope here, as for guest sessions; a per-owner limit and rate limiting come with the first abuse report or before public launch |
| `GET /trips` returns every trip of the owner | A person has a handful of trips; paging is added when the list is shown with more than a screen of items |
| Deleting a user cascades to its trips | Intended; the guest merge transfers first, inside one transaction (flow 3), and a test covers it against PostgreSQL |
| #47 may need day rows after all | `dayCount` stays the source of the number of days; a day table can be added without changing this API |

## Migration Plan

1. `pnpm --filter @travel/db db:generate` creates the migration for `trips`; it only adds a table.
2. Deploy: run `db:migrate` before the api starts. Rollback: drop the `trips` table (no other table refers to it).

## Open Questions

- None for this change. The rule for stops when `dayCount` shrinks belongs to #47.
