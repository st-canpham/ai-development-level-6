# map Specification

## Purpose

Shows the base map of Vietnam that every map feature of the web app draws on (place search, trip routes, shared trips): which vendor style it loads, where it opens, how it moves to the person's own position, and what a person sees when the map cannot be shown. It also fixes which environment variable holds the VietMap key of each side, so the server key never reaches a browser.

The map sits in a region with the accessible name `Bản đồ` (Vietnamese) or `Map` (English). The region has `aria-busy` `true` while the map is loading and `false` otherwise.

The Vietnam overview is the view at latitude `16.0`, longitude `106.0`, zoom `5`. The Vietnam box is latitude `8.0` to `23.5` and longitude `102.0` to `110.0`, both ends included.

## Requirements

### Requirement: REQ-41-1 VietMap map on the map page

WHEN a person opens `/map` and the web app has a VietMap tilemap key, the system SHALL show a map that loads its style from `https://maps.vietmap.vn/api/maps/raster/styles.json?apikey=<tilemap key>` and opens on the Vietnam overview (latitude `16.0`, longitude `106.0`, zoom `5`).

#### Scenario: Style is requested with the tilemap key

- **WHEN** the tilemap key is `tm-key-123` and a person opens `/map`
- **THEN** the browser requests `https://maps.vietmap.vn/api/maps/raster/styles.json?apikey=tm-key-123`

#### Scenario: Map is ready after the style loads

- **WHEN** the style request answers `200` with the style `{ "version": 8, "sources": {}, "layers": [] }`
- **THEN** the region named `Bản đồ` has `aria-busy` `false`
- **AND** the text `Không tải được bản đồ. Vui lòng thử lại.` is not on the page

#### Scenario: Region is busy while the style is loading

- **WHEN** a person opens `/map` and the style request has not answered yet
- **THEN** the region named `Bản đồ` has `aria-busy` `true`

#### Scenario: Key is encoded in the style URL

- **WHEN** the tilemap key is `a b&c=d`
- **THEN** the style URL is `https://maps.vietmap.vn/api/maps/raster/styles.json?apikey=a%20b%26c%3Dd`

#### Scenario: Spaces around the key are dropped

- **WHEN** the tilemap key is `  tm-key-123  ` (2 spaces on each side)
- **THEN** the style URL is `https://maps.vietmap.vn/api/maps/raster/styles.json?apikey=tm-key-123`

#### Scenario: Map opens on the Vietnam overview

- **WHEN** the map is created
- **THEN** its first view has longitude `106.0`, latitude `16.0` and zoom `5`

### Requirement: REQ-41-2 Notice when the tilemap key is missing

IF the web app has no VietMap tilemap key (empty, or only whitespace), THEN the system SHALL show a notice that names `NEXT_PUBLIC_VIETMAP_TILEMAP_KEY` in place of the map, send no request to `maps.vietmap.vn` and not ask the browser for the person's position.

#### Scenario: Empty key

- **WHEN** the tilemap key is the empty string and a person opens `/map` in Vietnamese
- **THEN** the page shows `Chưa cấu hình NEXT_PUBLIC_VIETMAP_TILEMAP_KEY trong apps/web/.env.local nên chưa hiển thị được bản đồ.`
- **AND** the page has no region named `Bản đồ`
- **AND** the browser sends `0` requests to `maps.vietmap.vn`
- **AND** the browser shows no position permission prompt

#### Scenario: Whitespace key

- **WHEN** the tilemap key is 3 spaces
- **THEN** there is no style URL and the notice of the previous scenario is shown

#### Scenario: English notice

- **WHEN** the tilemap key is the empty string and a person opens `/map` in English
- **THEN** the page shows `NEXT_PUBLIC_VIETMAP_TILEMAP_KEY is not set in apps/web/.env.local, so the map cannot be shown.`

### Requirement: REQ-41-3 Notice when the map cannot load

IF a request for the VietMap style or for a map tile fails (an HTTP status other than `200`, or no answer) before the map has finished its first load, THEN the system SHALL show the alert `Không tải được bản đồ. Vui lòng thử lại.` in Vietnamese or `The map could not be loaded. Please try again.` in English, and keep it shown after the map finishes loading.

#### Scenario: Wrong key

- **WHEN** the style request answers `401` with an empty body
- **THEN** the page shows the alert `Không tải được bản đồ. Vui lòng thử lại.`
- **AND** the region named `Bản đồ` has `aria-busy` `false`

#### Scenario: Alert stays after the first load

- **WHEN** a map tile request answers `401` while the map is loading and the map then finishes its first load
- **THEN** the alert `Không tải được bản đồ. Vui lòng thử lại.` is still shown and the region named `Bản đồ` has `aria-busy` `false`

#### Scenario: Quota used up

- **WHEN** every map tile request answers `423` with a plain-text body
- **THEN** the page shows the alert `Không tải được bản đồ. Vui lòng thử lại.`

#### Scenario: Too many requests

- **WHEN** every map tile request answers `429`
- **THEN** the page shows the alert `Không tải được bản đồ. Vui lòng thử lại.`

#### Scenario: Style cannot be fetched

- **WHEN** the style request answers `500`
- **THEN** the page shows the alert `Không tải được bản đồ. Vui lòng thử lại.`
- **AND** the region named `Bản đồ` has `aria-busy` `false`

#### Scenario: No network

- **WHEN** the style request is aborted before any answer
- **THEN** the page shows the alert `Không tải được bản đồ. Vui lòng thử lại.`

#### Scenario: Error after the map is ready raises no alert

- **WHEN** the map is ready (`aria-busy` `false`, no alert) and a later map tile request answers `500`
- **THEN** the alert is not shown and `aria-busy` stays `false`

### Requirement: REQ-41-4 VietMap services key of the api

The system SHALL read the VietMap services key of the api only from the optional environment variable `VIETMAP_API_KEY`.

#### Scenario: Key is set

- **WHEN** the api starts with `VIETMAP_API_KEY` set to `k`
- **THEN** the validated configuration holds `VIETMAP_API_KEY` `k`

#### Scenario: Key is not set

- **WHEN** the api starts without `VIETMAP_API_KEY`
- **THEN** the api starts and the validated configuration has no `VIETMAP_API_KEY`

#### Scenario: Key is not a string

- **WHEN** the api starts with `VIETMAP_API_KEY` set to the number `123`
- **THEN** environment validation fails and the api does not start

#### Scenario: Old Google variable is ignored

- **WHEN** the api starts with `GOOGLE_MAPS_API_KEY` set to `k` and without `VIETMAP_API_KEY`
- **THEN** the validated configuration has neither `GOOGLE_MAPS_API_KEY` nor `VIETMAP_API_KEY`

### Requirement: REQ-41-5 Map moves to the person's position

WHEN a person opens `/map` with a tilemap key and the browser returns the person's position inside the Vietnam box (latitude `8.0` to `23.5`, longitude `102.0` to `110.0`), the system SHALL show on the map a marker named `Vị trí của bạn` in Vietnamese or `Your location` in English and SHALL centre the map on that position at zoom `13` unless a place picked in the place search is already shown.

#### Scenario: Person in Ha Noi allows the position

- **WHEN** a person opens `/map`, allows the position permission and the browser returns latitude `21.0285`, longitude `105.8542`
- **THEN** the map view becomes longitude `105.8542`, latitude `21.0285`, zoom `13`
- **AND** a marker named `Vị trí của bạn` is shown, with its centre at most `4` pixels from the centre of the region named `Bản đồ`

#### Scenario: Position is asked once when the page opens

- **WHEN** a person opens `/map` with a tilemap key
- **THEN** the browser is asked for the current position `1` time, with a time limit of `10000` ms, without high accuracy, accepting a position up to `300000` ms old

#### Scenario: Edges of the Vietnam box are inside

- **WHEN** the browser returns latitude `8.0`, longitude `102.0`, or latitude `23.5`, longitude `110.0`
- **THEN** the map view becomes that position at zoom `13` and the marker is shown

#### Scenario: English marker name

- **WHEN** a person opens `/map` in English and the browser returns latitude `21.0285`, longitude `105.8542`
- **THEN** a marker named `Your location` is shown

#### Scenario: Position arrives after a place was picked

- **WHEN** a person picks the place "Cầu Rồng" (latitude `16.0611`, longitude `108.2272`) in the place search and the browser then returns latitude `21.0285`, longitude `105.8542`
- **THEN** the tip of the pin named `Cầu Rồng` (the middle of its bottom edge) stays at most `4` pixels from the centre of the region named `Bản đồ`
- **AND** a marker named `Vị trí của bạn` is shown

### Requirement: REQ-41-6 Map stays on the overview without a position

IF the browser returns no position (permission denied, position unavailable, no position within `10000` ms, or no position support in the browser) or returns a position outside the Vietnam box, THEN the system SHALL keep the map on the Vietnam overview and show neither the position marker nor an alert.

#### Scenario: Permission denied

- **WHEN** a person opens `/map` and denies the position permission
- **THEN** the map stays at longitude `106.0`, latitude `16.0`, zoom `5`
- **AND** no marker named `Vị trí của bạn` is shown and no alert is shown

#### Scenario: Position unavailable or late

- **WHEN** the browser reports that the position is unavailable, or reports no position within `10000` ms
- **THEN** the map stays on the Vietnam overview with no marker and no alert

#### Scenario: Browser without position support

- **WHEN** the browser has no position API
- **THEN** the map stays on the Vietnam overview with no marker and no alert

#### Scenario: Person in Bangkok

- **WHEN** the browser returns latitude `13.7563`, longitude `100.5018`
- **THEN** the map stays on the Vietnam overview with no marker

#### Scenario: Person in Singapore

- **WHEN** the browser returns latitude `1.3521`, longitude `103.8198`
- **THEN** the map stays on the Vietnam overview with no marker

#### Scenario: Just outside the Vietnam box

- **WHEN** the browser returns latitude `7.9999`, longitude `105.0`, or latitude `23.5001`, longitude `105.0`, or latitude `16.0`, longitude `101.9999`, or latitude `16.0`, longitude `110.0001`
- **THEN** the map stays on the Vietnam overview with no marker

### Requirement: REQ-41-7 Position stays in the browser

The system SHALL keep the person's position only in the memory of the open page, sending it in no request to the api and writing it to no browser storage.

#### Scenario: No api request carries the position

- **WHEN** the browser returns latitude `21.0285`, longitude `105.8542` and the map has moved to it
- **THEN** `0` requests to the api contain `21.0285` or `105.8542` in their URL or body

#### Scenario: Nothing is stored

- **WHEN** the browser returns latitude `21.0285`, longitude `105.8542` and the map has moved to it
- **THEN** `localStorage`, `sessionStorage` and the page's cookies hold no value containing `21.0285` or `105.8542`
