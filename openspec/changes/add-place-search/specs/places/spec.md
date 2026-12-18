# Spec Delta

## Purpose

Lets a traveller find a place by typing its name and get its coordinates to show it on the map, through the HTTP API for the web app now and native mobile apps later, while keeping the Google Maps Platform key and quota on the server.

Place error responses (REQ-11-3 and REQ-11-4) have the body `{ statusCode, code, message }`, the same shape as auth errors. `lang` is `vi` or `en` (default `vi`) and sets the language of names and addresses. The examples use the fake map provider's fixed places, among them `fake-cau-rong` "Cầu Rồng", address "Đường Nguyễn Văn Linh, Hải Châu, Đà Nẵng", location `16.0611, 108.2272`, and `fake-cafe-da-lat-mong-mo` "Cà phê Đà Lạt Mộng Mơ", address "12 Trần Phú, Phường 3, Đà Lạt, Lâm Đồng", location `11.9416, 108.4383`.

## ADDED Requirements

### Requirement: REQ-11-1 Place suggestions while typing

WHEN an authenticated client calls `GET /places/autocomplete` with a valid `q`, `lat`, `lng` and `sessionToken`, the system SHALL answer `200` with `suggestions`: at most 5 places matching `q`, each with `placeId`, `name` and `address`, in the order the map provider ranks them.

#### Scenario: Typing a café name

- **WHEN** a guest calls `GET /places/autocomplete?q=cà phê Đà Lạt&lat=11.9404&lng=108.4583&sessionToken=00000000-0000-4000-8000-000000000001`
- **THEN** the system answers `200` with `suggestions` `[{ "placeId": "fake-cafe-da-lat-mong-mo", "name": "Cà phê Đà Lạt Mộng Mơ", "address": "12 Trần Phú, Phường 3, Đà Lạt, Lâm Đồng" }]`
- **AND** no suggestion has a `location` field

#### Scenario: Surrounding spaces and letter case are ignored

- **WHEN** a guest calls `GET /places/autocomplete` with `q` `"  CẦU RỒNG  "`, `lat` `16.0471`, `lng` `108.2208` and a valid `sessionToken`
- **THEN** the system answers `200` with `suggestions` whose first item has `placeId` `fake-cau-rong`

#### Scenario: More than 5 matches

- **WHEN** the map provider has 7 places whose names contain `"Đà Nẵng"` and a guest calls `GET /places/autocomplete` with `q` `"Đà Nẵng"`
- **THEN** the system answers `200` with exactly 5 `suggestions`, the first 5 in the provider's order

#### Scenario: No match

- **WHEN** a guest calls `GET /places/autocomplete` with `q` `"zzqx"`, `lat` `16.0471`, `lng` `108.2208` and a valid `sessionToken`
- **THEN** the system answers `200` with `suggestions` `[]`

### Requirement: REQ-11-2 Place request validation

IF a place request has `q` shorter than 2 or longer than 100 characters after trimming, a missing or non-numeric `lat` or `lng`, `lat` outside [-90, 90], `lng` outside [-180, 180], a `sessionToken` that is not a UUID, a `lang` other than `vi` or `en`, or a `placeId` that is not 1 to 255 characters of `A-Z`, `a-z`, `0-9`, `_` or `-`, THEN the system SHALL answer `400` without calling the map provider.

#### Scenario: Query of one character

- **WHEN** a guest calls `GET /places/autocomplete` with `q` `"a"`, `lat` `16.0471`, `lng` `108.2208` and a valid `sessionToken`
- **THEN** the system answers `400` and the map provider receives 0 calls

#### Scenario: Query of two characters after trimming is accepted

- **WHEN** a guest calls `GET /places/autocomplete` with `q` `"  ab  "`, `lat` `16.0471`, `lng` `108.2208` and a valid `sessionToken`
- **THEN** the system answers `200` and the map provider receives the query `"ab"`

#### Scenario: Query of 101 characters

- **WHEN** a guest calls `GET /places/autocomplete` with a `q` of 101 characters `"a"`
- **THEN** the system answers `400`, while a `q` of 100 characters answers `200`

#### Scenario: Coordinates out of range

- **WHEN** a guest calls `GET /places/autocomplete` with `q` `"cầu"` and `lat` `90.0001` or `lng` `-180.0001`, or without `lat`
- **THEN** the system answers `400`, while `lat` `90` with `lng` `-180` answers `200`

#### Scenario: Session token is not a UUID

- **WHEN** a guest calls `GET /places/autocomplete` with `sessionToken` `"abc"`, or without `sessionToken`
- **THEN** the system answers `400`

#### Scenario: Unsupported language

- **WHEN** a guest calls `GET /places/autocomplete` with valid values and `lang` `"fr"`
- **THEN** the system answers `400`

#### Scenario: Malformed place id

- **WHEN** a guest calls `GET /places/abc$def`, or `GET /places/` followed by 256 characters `"a"`
- **THEN** the system answers `400` and the map provider receives 0 calls

### Requirement: REQ-11-3 Place details with coordinates

WHEN an authenticated client calls `GET /places/:placeId` for a place the map provider knows, the system SHALL answer `200` with `placeId`, `name`, `address` and `location` (`lat`, `lng`), and IF the map provider does not know the place, THEN the system SHALL answer `404` with code `PLACE_NOT_FOUND`.

#### Scenario: Picking a suggestion

- **WHEN** a guest calls `GET /places/fake-cau-rong?sessionToken=00000000-0000-4000-8000-000000000001`
- **THEN** the system answers `200` with `{ "placeId": "fake-cau-rong", "name": "Cầu Rồng", "address": "Đường Nguyễn Văn Linh, Hải Châu, Đà Nẵng", "location": { "lat": 16.0611, "lng": 108.2272 } }`

#### Scenario: Session token is optional for details

- **WHEN** a guest calls `GET /places/fake-cau-rong` without `sessionToken`
- **THEN** the system answers `200` with `placeId` `fake-cau-rong`

#### Scenario: Unknown place

- **WHEN** a guest calls `GET /places/fake-unknown-place`
- **THEN** the system answers `404` with `{ "statusCode": 404, "code": "PLACE_NOT_FOUND", "message": "Place not found" }`

### Requirement: REQ-11-4 Map provider failure

IF the map provider fails, refuses the request, or gives no answer within 5000 ms while serving `GET /places/autocomplete` or `GET /places/:placeId`, THEN the system SHALL answer `502` with code `MAP_PROVIDER_UNAVAILABLE` and a body that holds no API key and no provider response text.

#### Scenario: Provider error

- **WHEN** Google Places answers a guest's autocomplete call with HTTP `500`
- **THEN** the system answers `502` with `{ "statusCode": 502, "code": "MAP_PROVIDER_UNAVAILABLE", "message": "Map provider unavailable" }`

#### Scenario: Quota exceeded or key refused

- **WHEN** Google Places answers a details call with HTTP `429` (daily quota reached) or `403` (key refused)
- **THEN** the system answers `502` with code `MAP_PROVIDER_UNAVAILABLE`
- **AND** the response body does not contain the value of `GOOGLE_MAPS_API_KEY`

#### Scenario: Timeout

- **WHEN** Google Places has not answered an autocomplete call 5000 ms after it was sent
- **THEN** the system aborts the call and answers `502` with code `MAP_PROVIDER_UNAVAILABLE`, while an answer at 4999 ms is returned as `200`

#### Scenario: Network failure

- **WHEN** the call to Google Places fails before any HTTP answer (DNS or connection error)
- **THEN** the system answers `502` with code `MAP_PROVIDER_UNAVAILABLE`

### Requirement: REQ-11-5 Place endpoints need an access token

IF a call to `GET /places/autocomplete` or `GET /places/:placeId` has no valid access token, THEN the system SHALL answer `401` with the auth error code and SHALL NOT call the map provider.

#### Scenario: No token

- **WHEN** a client calls `GET /places/autocomplete` with valid query values and no `Authorization` header
- **THEN** the system answers `401` with code `AUTH_REQUIRED` and the map provider receives 0 calls

#### Scenario: Expired token

- **WHEN** a client calls `GET /places/fake-cau-rong` with an access token issued at 10:00:00 and the clock reads 10:15:00
- **THEN** the system answers `401` with code `AUTH_TOKEN_EXPIRED`

#### Scenario: Guest and signed-in users are both allowed

- **WHEN** a guest and a user signed in with Google each call `GET /places/fake-cau-rong` with their own access token
- **THEN** both calls answer `200`

### Requirement: REQ-11-6 Map provider selection

The system SHALL use the map provider named by `MAP_PROVIDER` (`fake` when unset, or `google`) and SHALL refuse to start when `MAP_PROVIDER` is `google` without `GOOGLE_MAPS_API_KEY`, when it is `fake` with `NODE_ENV=production`, or when it has any other value.

#### Scenario: Default is the fake provider

- **WHEN** the api starts with `MAP_PROVIDER` unset and `GOOGLE_MAPS_API_KEY` set, and a guest calls `GET /places/autocomplete` with `q` `"cầu rồng"`
- **THEN** the system answers `200` with `placeId` `fake-cau-rong` first
- **AND** 0 requests are sent to `places.googleapis.com`

#### Scenario: Google without a key

- **WHEN** the api starts with `MAP_PROVIDER=google` and no `GOOGLE_MAPS_API_KEY`
- **THEN** start-up fails with an error naming `GOOGLE_MAPS_API_KEY`

#### Scenario: Fake provider in production

- **WHEN** the api starts with `NODE_ENV=production` and `MAP_PROVIDER` unset
- **THEN** start-up fails with an error naming `MAP_PROVIDER`

#### Scenario: Unknown provider

- **WHEN** the api starts with `MAP_PROVIDER=goong`
- **THEN** start-up fails with an error naming `MAP_PROVIDER`

### Requirement: REQ-11-7 Google requests carry the session and only the shown fields

WHERE `MAP_PROVIDER` is `google`, the system SHALL send each place call to Google Places API (New) with the API key in the `X-Goog-Api-Key` header, the client's `sessionToken` and `lang`, a location bias circle of 50000 m around `lat`/`lng` for autocomplete, and a field mask of `id,displayName,formattedAddress,location` for details.

#### Scenario: Autocomplete request

- **WHEN** a guest calls `GET /places/autocomplete?q=cầu rồng&lat=16.0471&lng=108.2208&sessionToken=00000000-0000-4000-8000-000000000001&lang=vi`
- **THEN** the system sends `POST https://places.googleapis.com/v1/places:autocomplete` with header `X-Goog-Api-Key` set to `GOOGLE_MAPS_API_KEY` and body `{ "input": "cầu rồng", "sessionToken": "00000000-0000-4000-8000-000000000001", "languageCode": "vi", "locationBias": { "circle": { "center": { "latitude": 16.0471, "longitude": 108.2208 }, "radius": 50000 } } }`
- **AND** maps each `suggestions[].placePrediction` to `placeId` from `placeId`, `name` from `structuredFormat.mainText.text` and `address` from `structuredFormat.secondaryText.text` (`""` when absent), skipping query predictions

#### Scenario: Details request

- **WHEN** a guest calls `GET /places/ChIJabc123?sessionToken=00000000-0000-4000-8000-000000000001&lang=en`
- **THEN** the system sends `GET https://places.googleapis.com/v1/places/ChIJabc123?sessionToken=00000000-0000-4000-8000-000000000001&languageCode=en` with header `X-Goog-FieldMask` `id,displayName,formattedAddress,location`
- **AND** answers `200` with `placeId` from `id`, `name` from `displayName.text`, `address` from `formattedAddress` and `location` from `location.latitude` and `location.longitude`

#### Scenario: Google does not know the place

- **WHEN** Google Places answers a details call with HTTP `404`, or HTTP `400` with status `INVALID_ARGUMENT`
- **THEN** the system answers `404` with code `PLACE_NOT_FOUND`
