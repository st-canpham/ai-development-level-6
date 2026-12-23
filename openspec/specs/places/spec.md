# places Specification

## Purpose

Lets a traveller find a place by typing its name and get its coordinates to show it on the map, through the HTTP API for the web app now and native mobile apps later, while keeping the VietMap services key and quota on the server.

Place error responses (REQ-11-3 and REQ-11-4) have the body `{ statusCode, code, message }`, the same shape as auth errors. Names and addresses are in Vietnamese, and addresses use the 2-level format (ward, then province or city). `placeId` is the map provider's lookup reference: a client uses it for the lookup that follows the search that returned it and does not keep it as a long-lived key.

The examples use the fake map provider's fixed places, among them `fake-cau-rong` "Cầu Rồng", address "Phường Hải Châu, Thành phố Đà Nẵng", location `16.0611, 108.2272`, and `fake-cafe-da-lat-mong-mo` "Cà phê Đà Lạt Mộng Mơ", address "Phường Xuân Hương - Đà Lạt, Tỉnh Lâm Đồng", location `11.9416, 108.4383`.

## Requirements

### Requirement: REQ-11-1 Place suggestions while typing

WHEN an authenticated client calls `GET /places/autocomplete` with a valid `q`, `lat` and `lng`, the system SHALL answer `200` with `suggestions`: at most 5 places matching `q`, each with `placeId`, `name` and `address`, in the order the map provider ranks them.

#### Scenario: Typing a café name

- **WHEN** a guest calls `GET /places/autocomplete?q=cà phê Đà Lạt&lat=11.9404&lng=108.4583`
- **THEN** the system answers `200` with `suggestions` `[{ "placeId": "fake-cafe-da-lat-mong-mo", "name": "Cà phê Đà Lạt Mộng Mơ", "address": "Phường Xuân Hương - Đà Lạt, Tỉnh Lâm Đồng" }]`
- **AND** no suggestion has a `location` field

#### Scenario: Surrounding spaces and letter case are ignored

- **WHEN** a guest calls `GET /places/autocomplete` with `q` `"  CẦU RỒNG  "`, `lat` `16.0471` and `lng` `108.2208`
- **THEN** the system answers `200` with `suggestions` whose first item has `placeId` `fake-cau-rong`

#### Scenario: More than 5 matches

- **WHEN** the map provider has 7 places whose names contain `"Đà Nẵng"` and a guest calls `GET /places/autocomplete` with `q` `"Đà Nẵng"`, `lat` `16.0471` and `lng` `108.2208`
- **THEN** the system answers `200` with exactly 5 `suggestions`, the first 5 in the provider's order

#### Scenario: No match

- **WHEN** a guest calls `GET /places/autocomplete` with `q` `"zzqx"`, `lat` `16.0471` and `lng` `108.2208`
- **THEN** the system answers `200` with `suggestions` `[]`

### Requirement: REQ-11-2 Place request validation

IF a place request has `q` shorter than 2 or longer than 100 characters after trimming, a missing or non-numeric `lat` or `lng`, `lat` outside [-90, 90], `lng` outside [-180, 180], or a `placeId` that is not 1 to 512 characters of `A-Z`, `a-z`, `0-9`, `_`, `-` or `:`, THEN the system SHALL answer `400` without calling the map provider.

#### Scenario: Query of one character

- **WHEN** a guest calls `GET /places/autocomplete` with `q` `"a"`, `lat` `16.0471` and `lng` `108.2208`
- **THEN** the system answers `400` and the map provider receives 0 calls

#### Scenario: Query of two characters after trimming is accepted

- **WHEN** a guest calls `GET /places/autocomplete` with `q` `"  ab  "`, `lat` `16.0471` and `lng` `108.2208`
- **THEN** the system answers `200` and the map provider receives the query `"ab"`

#### Scenario: Query of 101 characters

- **WHEN** a guest calls `GET /places/autocomplete` with a `q` of 101 characters `"a"`, `lat` `16.0471` and `lng` `108.2208`
- **THEN** the system answers `400`, while a `q` of 100 characters answers `200`

#### Scenario: Coordinates out of range

- **WHEN** a guest calls `GET /places/autocomplete` with `q` `"cầu"` and `lat` `90.0001` or `lng` `-180.0001`, or without `lat`
- **THEN** the system answers `400`, while `lat` `90` with `lng` `-180` answers `200`

#### Scenario: Coordinates that are not numbers

- **WHEN** a guest calls `GET /places/autocomplete` with `q` `"cầu"`, `lng` `108.2208` and `lat` `"abc"` or the empty value `lat=`
- **THEN** the system answers `400` and the map provider receives 0 calls

#### Scenario: Place id with a provider prefix is accepted

- **WHEN** a guest calls `GET /places/auto:RAkPcicm-Z3d_NQ` with the fake map provider
- **THEN** the system answers `404` with code `PLACE_NOT_FOUND` and the map provider receives 1 call with the place id `auto:RAkPcicm-Z3d_NQ`

#### Scenario: Malformed place id

- **WHEN** a guest calls `GET /places/abc$def`, or `GET /places/` followed by 513 characters `"a"`
- **THEN** the system answers `400` and the map provider receives 0 calls, while a place id of 512 characters `"a"` answers `404`

### Requirement: REQ-11-3 Place details with coordinates

WHEN an authenticated client calls `GET /places/:placeId` for a place the map provider knows, the system SHALL answer `200` with `placeId`, `name`, `address` and `location` (`lat`, `lng`), and IF the map provider does not know the place, THEN the system SHALL answer `404` with code `PLACE_NOT_FOUND`.

#### Scenario: Picking a suggestion

- **WHEN** a guest calls `GET /places/fake-cau-rong`
- **THEN** the system answers `200` with `{ "placeId": "fake-cau-rong", "name": "Cầu Rồng", "address": "Phường Hải Châu, Thành phố Đà Nẵng", "location": { "lat": 16.0611, "lng": 108.2272 } }`

#### Scenario: Unknown place

- **WHEN** a guest calls `GET /places/fake-unknown-place`
- **THEN** the system answers `404` with `{ "statusCode": 404, "code": "PLACE_NOT_FOUND", "message": "Place not found" }`

### Requirement: REQ-11-4 Map provider failure

IF the map provider fails, refuses the request, gives an answer that cannot be read, or gives no answer within 5000 ms while serving `GET /places/autocomplete` or `GET /places/:placeId`, THEN the system SHALL answer `502` with code `MAP_PROVIDER_UNAVAILABLE` and a body that holds no API key and no provider response text.

#### Scenario: Provider error

- **WHEN** VietMap answers a guest's autocomplete call with HTTP `500`
- **THEN** the system answers `502` with `{ "statusCode": 502, "code": "MAP_PROVIDER_UNAVAILABLE", "message": "Map provider unavailable" }`

#### Scenario: Quota used up

- **WHEN** VietMap answers a place call with HTTP `423` and the text body `Your request is limited`
- **THEN** the system answers `502` with code `MAP_PROVIDER_UNAVAILABLE`
- **AND** the response body does not contain `Your request is limited`

#### Scenario: Key refused

- **WHEN** `VIETMAP_API_KEY` is `test-services-key` and VietMap answers an autocomplete call with HTTP `401` and an empty body
- **THEN** the system answers `502` with code `MAP_PROVIDER_UNAVAILABLE`
- **AND** the response body does not contain `test-services-key`

#### Scenario: Answer that cannot be read

- **WHEN** VietMap answers an autocomplete call with HTTP `200` and a body that is not JSON, or JSON that is not an array
- **THEN** the system answers `502` with code `MAP_PROVIDER_UNAVAILABLE`

#### Scenario: Timeout

- **WHEN** VietMap has not answered an autocomplete call 5000 ms after it was sent
- **THEN** the system aborts the call and answers `502` with code `MAP_PROVIDER_UNAVAILABLE`, while an answer at 4999 ms is returned as `200`

#### Scenario: Network failure

- **WHEN** the call to VietMap fails before any HTTP answer (DNS or connection error)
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

The system SHALL use the map provider named by `MAP_PROVIDER` (`fake` when unset, or `vietmap`) and SHALL refuse to start when `MAP_PROVIDER` is `vietmap` without `VIETMAP_API_KEY`, when it is `fake` with `NODE_ENV=production`, or when it has any other value.

#### Scenario: Default is the fake provider

- **WHEN** the api starts with `MAP_PROVIDER` unset and `VIETMAP_API_KEY` set, and a guest calls `GET /places/autocomplete` with `q` `"cầu rồng"`, `lat` `16.0471` and `lng` `108.2208`
- **THEN** the system answers `200` with `placeId` `fake-cau-rong` first
- **AND** 0 requests are sent to `maps.vietmap.vn`

#### Scenario: VietMap without a key

- **WHEN** the api starts with `MAP_PROVIDER=vietmap` and `VIETMAP_API_KEY` unset, `""` or `"   "` (3 spaces)
- **THEN** start-up fails with an error naming `VIETMAP_API_KEY`

#### Scenario: Fake provider in production

- **WHEN** the api starts with `NODE_ENV=production` and `MAP_PROVIDER` unset
- **THEN** start-up fails with an error naming `MAP_PROVIDER`

#### Scenario: Unknown provider

- **WHEN** the api starts with `MAP_PROVIDER=google`
- **THEN** start-up fails with an error naming `MAP_PROVIDER`

### Requirement: REQ-11-7 VietMap requests carry the key and only the needed parameters

WHERE `MAP_PROVIDER` is `vietmap`, the system SHALL send each autocomplete call as `GET https://maps.vietmap.vn/api/autocomplete/v4` with exactly the parameters `apikey`, `text`, `focus` (`lat,lng`) and `display_type=1`, and each place call as `GET https://maps.vietmap.vn/api/place/v4` with exactly the parameters `apikey` and `refid`, where `apikey` is `VIETMAP_API_KEY`.

#### Scenario: Autocomplete request

- **WHEN** `VIETMAP_API_KEY` is `test-services-key` and a guest calls `GET /places/autocomplete?q=cầu rồng&lat=16.0471&lng=108.2208`
- **THEN** the system sends one `GET` to `https://maps.vietmap.vn/api/autocomplete/v4` whose query parameters are `apikey` `test-services-key`, `text` `cầu rồng`, `focus` `16.0471,108.2208` and `display_type` `1`, and no other parameter
- **AND** maps each item of the answer to `placeId` from `ref_id`, `name` from `name` and `address` from `address`, skipping items whose `ref_id` or `name` is missing or `""`

#### Scenario: More than 5 items from VietMap

- **WHEN** VietMap answers an autocomplete call with 10 items
- **THEN** the system answers `200` with the first 5 items as `suggestions`

#### Scenario: Place request

- **WHEN** a guest calls `GET /places/auto:RAkPcicm-Z3d_NQ` and VietMap answers `{ "display": "Cầu Rồng,Phường Hải Châu,Thành Phố Đà Nẵng", "name": "Cầu Rồng", "address": "", "lat": 16.0611, "lng": 108.2272 }`
- **THEN** the system has sent one `GET` to `https://maps.vietmap.vn/api/place/v4` whose query parameters are `apikey` and `refid` `auto:RAkPcicm-Z3d_NQ`, and no other parameter
- **AND** answers `200` with `{ "placeId": "auto:RAkPcicm-Z3d_NQ", "name": "Cầu Rồng", "address": "Cầu Rồng,Phường Hải Châu,Thành Phố Đà Nẵng", "location": { "lat": 16.0611, "lng": 108.2272 } }`

#### Scenario: Street address without a place name

- **WHEN** VietMap answers a place call with `{ "display": "197 Đường Trần Phú,Phường Chợ Quán,Thành Phố Hồ Chí Minh", "name": "", "address": "197 Đường Trần Phú", "lat": 10.759222947000069, "lng": 106.67590269100003 }`
- **THEN** the system answers `200` with `name` `"197 Đường Trần Phú"` and `address` `"197 Đường Trần Phú,Phường Chợ Quán,Thành Phố Hồ Chí Minh"`

#### Scenario: Place with neither a name nor a street address

- **WHEN** VietMap answers a place call with `{ "display": "Phường Hải Châu,Thành Phố Đà Nẵng", "name": "", "address": "", "lat": 16.0611, "lng": 108.2272 }`
- **THEN** the system answers `200` with `name` `"Phường Hải Châu,Thành Phố Đà Nẵng"` and `address` `"Phường Hải Châu,Thành Phố Đà Nẵng"`

#### Scenario: VietMap does not know the place

- **WHEN** VietMap answers a place call with HTTP `400` or `404`, or with HTTP `200` and a JSON object whose `lat` or `lng` is not a number
- **THEN** the system answers `404` with code `PLACE_NOT_FOUND`
