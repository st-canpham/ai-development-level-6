# Spec Delta

## ADDED Requirements

### Requirement: REQ-46-8 City suggestions

WHEN an authenticated client calls `GET /places/autocomplete` with a valid `q`, `lat` and `lng` and `type=city`, the system SHALL answer `200` with `suggestions` holding at most 5 places that are each a province, a centrally-run city, or a city or town of district level, in the order the map provider ranks them, and IF `type` has another value, THEN the system SHALL answer `400` without calling the map provider.

#### Scenario: Typing a city name

- **WHEN** a guest calls `GET /places/autocomplete?q=đà lạt&lat=16.0471&lng=108.2208&type=city`
- **THEN** the system answers `200` with `suggestions` `[{ "placeId": "fake-thanh-pho-da-lat", "name": "Thành phố Đà Lạt", "address": "Thành phố Đà Lạt, Tỉnh Lâm Đồng" }]`

#### Scenario: A name shared by a city and other places

- **WHEN** a guest calls `GET /places/autocomplete?q=đà nẵng&lat=16.0471&lng=108.2208&type=city`
- **THEN** `suggestions` holds 1 place, `"Thành phố Đà Nẵng"` with `placeId` `fake-thanh-pho-da-nang`, and none of "Bảo tàng Đà Nẵng", "Ga Đà Nẵng" or "Sân bay quốc tế Đà Nẵng"

#### Scenario: A place that is not a city

- **WHEN** a guest calls `GET /places/autocomplete?q=cầu rồng&lat=16.0471&lng=108.2208&type=city`
- **THEN** the system answers `200` with `{ "suggestions": [] }`

#### Scenario: Search without a type is unchanged

- **WHEN** a guest calls `GET /places/autocomplete?q=đà lạt&lat=16.0471&lng=108.2208`
- **THEN** `suggestions` holds "Cà phê Đà Lạt Mộng Mơ" and "Chợ Đà Lạt" and does not hold "Thành phố Đà Lạt"

#### Scenario: Unknown type

- **WHEN** a guest calls `GET /places/autocomplete?q=đà lạt&lat=16.0471&lng=108.2208&type=street`, or the same with `type=`
- **THEN** each call answers `400` and the map provider receives 0 calls

#### Scenario: City details

- **WHEN** a guest calls `GET /places/fake-thanh-pho-da-lat`
- **THEN** the system answers `200` with `name` `"Thành phố Đà Lạt"`, `address` `"Thành phố Đà Lạt, Tỉnh Lâm Đồng"` and `location` `{ "lat": 11.9521, "lng": 108.4458 }`

### Requirement: REQ-46-9 VietMap city search

WHERE `MAP_PROVIDER` is `vietmap`, the system SHALL send each autocomplete call that has `type=city` as `GET https://maps.vietmap.vn/api/autocomplete/v4` with exactly the parameters `apikey`, `text`, `focus` (`lat,lng`), `display_type=2` and `layers=CITY,DIST`, SHALL keep only the items whose first entry of `boundaries` has `type` `0`, or `type` `1` with the `prefix` `Thành phố` or `Thị xã`, and of those SHALL keep the first and each later item whose `name` holds the text, compared in lower case without diacritics.

#### Scenario: City request

- **WHEN** `VIETMAP_API_KEY` is `test-services-key` and a guest calls `GET /places/autocomplete?q=đà lạt&lat=16.0471&lng=108.2208&type=city`
- **THEN** the system sends one `GET` to `https://maps.vietmap.vn/api/autocomplete/v4` whose query parameters are `apikey` `test-services-key`, `text` `đà lạt`, `focus` `16.0471,108.2208`, `display_type` `2` and `layers` `CITY,DIST`, and no other parameter

#### Scenario: Districts that are not cities are dropped

- **WHEN** VietMap answers a city call with 5 items whose first boundaries are `{ "type": 1, "prefix": "Thành phố", "full_name": "Thành phố Đà Lạt" }`, `{ "type": 1, "prefix": "Quận", "full_name": "Quận Ba Đình" }`, `{ "type": 1, "prefix": "Huyện", "full_name": "Huyện Côn Đảo" }`, `{ "type": 1, "prefix": "Thị xã", "full_name": "Thị xã Sa Pa" }` and `{ "type": 0, "prefix": "Tỉnh", "full_name": "Tỉnh Lâm Đồng" }`
- **THEN** the boundary rule keeps 3 items in this order: "Thành phố Đà Lạt", "Thị xã Sa Pa", "Tỉnh Lâm Đồng"; with `q` `a`, which each of the 3 names holds, `suggestions` holds these 3 places

#### Scenario: Cities VietMap adds that do not match the text

- **WHEN** a guest searches cities with `q` `đà lạt` and VietMap answers with the district-level cities "Thành phố Đà Lạt", "Thành phố Long Xuyên", "Thành phố Vũng Tàu", "Thành phố Bạc Liêu" and "Thành phố Bắc Giang", in this order
- **THEN** `suggestions` holds 1 place, "Thành phố Đà Lạt"

#### Scenario: Text without diacritics, and several matches

- **WHEN** a guest searches cities with `q` `vung tau` and VietMap answers with "Tỉnh Bà Rịa-Vũng Tàu", "Thành phố Vũng Tàu" and "Thành phố Long Xuyên", in this order
- **THEN** `suggestions` holds 2 places in this order: "Tỉnh Bà Rịa-Vũng Tàu", "Thành phố Vũng Tàu"

#### Scenario: A first item found by another name

- **WHEN** a guest searches cities with `q` `sài gòn` and VietMap answers with "Thành phố Hồ Chí Minh", "Tỉnh Bà Rịa-Vũng Tàu" and "Tỉnh Bình Dương", in this order
- **THEN** `suggestions` holds 1 place, "Thành phố Hồ Chí Minh"

#### Scenario: Items without boundaries, and wards

- **WHEN** VietMap answers a city call with one item that has no `boundaries`, one whose `boundaries` is `[]`, and one whose first boundary has `type` `2`
- **THEN** the system answers `200` with `{ "suggestions": [] }`

#### Scenario: The 5 kept items

- **WHEN** a guest searches cities with `q` `tỉnh` and VietMap answers with 10 items, the items 1 to 4 districts with the prefix `Quận` and the items 5 to 10 provinces named "Tỉnh A" to "Tỉnh F"
- **THEN** `suggestions` holds 5 places: the items 5 to 9

## MODIFIED Requirements

### Requirement: REQ-11-7 VietMap requests carry the key and only the needed parameters

WHERE `MAP_PROVIDER` is `vietmap`, the system SHALL send each autocomplete call that has no `type` as `GET https://maps.vietmap.vn/api/autocomplete/v4` with exactly the parameters `apikey`, `text`, `focus` (`lat,lng`) and `display_type=1`, and each place call as `GET https://maps.vietmap.vn/api/place/v4` with exactly the parameters `apikey` and `refid`, where `apikey` is `VIETMAP_API_KEY`.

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
