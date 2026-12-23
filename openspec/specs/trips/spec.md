# trips Specification

## Purpose

Lets a person keep trips: a destination picked from the place search, an optional name, a number of days and an optional start date, owned by that person whether they are a guest or signed in. A trip is the container that later features fill with places day by day, draw on the map and share.

Of the map provider's data, the system stores only the place reference of the destination. Until VietMap confirms its terms on storing place data in writing, the name, address and location of a destination are read from the map provider for each response and never written to storage.

A trip in a response is `{ id, name, destination, dayCount, startDate, createdAt, updatedAt }`: `id` is a UUID, `name` is the name the person gave the trip or `null`, `destination` is `{ name, address, location: { lat, lng } }` as the map provider returns it for the stored place reference, or `null` when the map provider cannot return it, `startDate` is `YYYY-MM-DD` or `null`, `createdAt` and `updatedAt` are ISO 8601 instants. Error responses have the body `{ statusCode, code, message }`, the same shape as auth errors. In the examples, `G1` and `G2` are guests and `U1` is a user signed in with Google.

The examples use the fake map provider's fixed places: `fake-cau-rong` "Cầu Rồng", address "Phường Hải Châu, Thành phố Đà Nẵng", location `16.0611, 108.2272`, and `fake-ho-xuan-huong` "Hồ Xuân Hương". A place reference is the `placeId` of the place search: 1 to 512 characters of `A-Z`, `a-z`, `0-9`, `_`, `-` or `:`. Unless a scenario says otherwise, a trip named in an example was created with `destinationPlaceId` `fake-cau-rong` and that `name`.

## Requirements

### Requirement: REQ-46-1 Create a trip

WHEN an authenticated client calls `POST /trips` with a valid `destinationPlaceId` and `dayCount`, and optionally a valid `name` and `startDate`, the system SHALL create a trip owned by the caller that stores that place reference and no other data of the map provider, and answer `201` with the trip, and IF the map provider cannot return the place, THEN the system SHALL answer with the place error and create no trip.

#### Scenario: Guest creates a trip without a name or a start date

- **WHEN** guest `G1` calls `POST /trips` with `{ "destinationPlaceId": "fake-cau-rong", "dayCount": 3 }`
- **THEN** the system answers `201` with `name` `null`, `destination` `{ "name": "Cầu Rồng", "address": "Phường Hải Châu, Thành phố Đà Nẵng", "location": { "lat": 16.0611, "lng": 108.2272 } }`, `dayCount` `3`, `startDate` `null`, an `id` that is a UUID, and `createdAt` equal to `updatedAt`
- **AND** `GET /trips/<that id>` by `G1` answers `200` with the same trip

#### Scenario: Trip with a name and a start date

- **WHEN** user `U1` calls `POST /trips` with `{ "destinationPlaceId": "fake-ho-xuan-huong", "name": "  Đà Lạt mùa xuân  ", "dayCount": 2, "startDate": "2027-01-15" }`
- **THEN** the system answers `201` with `name` `"Đà Lạt mùa xuân"`, `destination.name` `"Hồ Xuân Hương"` and `startDate` `"2027-01-15"`

#### Scenario: Only the place reference is stored

- **WHEN** guest `G1` calls `POST /trips` with `{ "destinationPlaceId": "fake-cau-rong", "dayCount": 3 }`
- **THEN** the stored trip holds the place reference `fake-cau-rong` and a `null` name
- **AND** nothing in storage holds `"Cầu Rồng"`, `"Phường Hải Châu, Thành phố Đà Nẵng"`, `16.0611` or `108.2272`

#### Scenario: Place the map provider does not know

- **WHEN** guest `G1` calls `POST /trips` with `{ "destinationPlaceId": "fake-khong-co", "dayCount": 3 }`
- **THEN** the system answers `404` with code `PLACE_NOT_FOUND`, and `GET /trips` by `G1` answers `{ "trips": [] }`

#### Scenario: Map provider failure

- **WHEN** guest `G1` calls `POST /trips` with `{ "destinationPlaceId": "fake-cau-rong", "dayCount": 3 }` while the map provider fails
- **THEN** the system answers `502` with code `MAP_PROVIDER_UNAVAILABLE`, and `GET /trips` by `G1` answers `{ "trips": [] }`

### Requirement: REQ-46-2 Trip field validation

IF a `POST /trips` or `PATCH /trips/:tripId` body has a `name` outside 1 to 100 characters after trimming, a `dayCount` that is not an integer from 1 to 30, a `startDate` that is neither `null` nor a real calendar date from `2000-01-01` to `2100-12-31` written `YYYY-MM-DD`, a `destinationPlaceId` that is not a place reference, no `destinationPlaceId` or `dayCount` on `POST`, or no field at all on `PATCH`, THEN the system SHALL answer `400`, store no change and SHALL NOT call the map provider.

#### Scenario: Day count outside 1 to 30

- **WHEN** guest `G1` calls `POST /trips` with `destinationPlaceId` `"fake-cau-rong"` and `dayCount` `0`, `31`, `2.5` or `"3 ngày"`
- **THEN** each call answers `400`, the map provider receives 0 calls and `GET /trips` by `G1` answers `{ "trips": [] }`
- **AND** the same call with `dayCount` `1` or `30` answers `201`

#### Scenario: Name length

- **WHEN** guest `G1` calls `POST /trips` with `destinationPlaceId` `"fake-cau-rong"`, `dayCount` `2` and a `name` of `"   "`, or of 101 characters `"a"`
- **THEN** each call answers `400`, while a `name` of 100 characters `"a"` answers `201`

#### Scenario: Start date that is not a real date

- **WHEN** guest `G1` calls `POST /trips` with `destinationPlaceId` `"fake-cau-rong"`, `dayCount` `2` and `startDate` `"2027-02-30"`, `"15/01/2027"` or `"2027-1-5"`
- **THEN** each call answers `400`, while `startDate` `"2028-02-29"` answers `201`

#### Scenario: Start date outside 2000 to 2100

- **WHEN** guest `G1` calls `POST /trips` with `destinationPlaceId` `"fake-cau-rong"`, `dayCount` `2` and `startDate` `"1999-12-31"`, `"2101-01-01"` or `"0000-01-01"`, or calls `PATCH` on its trip with `{ "startDate": "0000-01-01" }`
- **THEN** each call answers `400` and the map provider receives 0 calls
- **AND** `POST /trips` with `startDate` `"2000-01-01"` or `"2100-12-31"` answers `201`

#### Scenario: Destination reference that is not valid

- **WHEN** guest `G1` calls `POST /trips` with `dayCount` `2` and `destinationPlaceId` `""`, `"cầu rồng"` or 513 characters `"a"`
- **THEN** each call answers `400` and the map provider receives 0 calls

#### Scenario: Missing fields

- **WHEN** guest `G1` calls `POST /trips` with `{ "destinationPlaceId": "fake-cau-rong" }` or `{ "dayCount": 2 }`, or calls `PATCH /trips/<id of its trip>` with `{}`
- **THEN** each call answers `400` and the trip is unchanged

#### Scenario: Invalid update leaves the trip unchanged

- **WHEN** guest `G1` owns the trip `{ "name": "Sa Pa", "dayCount": 2 }` and calls `PATCH` on it with `{ "name": "Lào Cai", "dayCount": 31 }`
- **THEN** the system answers `400` and `GET` on the trip answers `name` `"Sa Pa"` and `dayCount` `2`

### Requirement: REQ-46-3 Read own trips

WHEN an authenticated client calls `GET /trips` or `GET /trips/:tripId`, the system SHALL answer `200` with trips the caller owns only, all of them under `trips` with the most recently created first, or the one with that id, each with the destination the map provider returns for its place reference, and IF the map provider cannot return a destination, THEN the system SHALL answer that trip with `destination` `null`.

#### Scenario: Destination is read from the map provider

- **WHEN** guest `G1` owns a trip created with `destinationPlaceId` `fake-cau-rong` and calls `GET /trips/<its id>`, and then `GET /trips`
- **THEN** both answers hold the trip with `destination.name` `"Cầu Rồng"` and `destination.location` `{ "lat": 16.0611, "lng": 108.2272 }`, and the map provider received the place reference `fake-cau-rong` once for each answer

#### Scenario: Map provider failure while reading

- **WHEN** guest `G1` owns the trip `{ "name": "Huế", "dayCount": 2 }` and calls `GET /trips/<its id>` and `GET /trips` while the map provider fails
- **THEN** both answers are `200` and hold the trip with `name` `"Huế"`, `dayCount` `2` and `destination` `null`

#### Scenario: Place the map provider no longer knows

- **WHEN** guest `G1` owns a trip whose stored place reference the map provider answers as unknown, and calls `GET /trips/<its id>`
- **THEN** the system answers `200` with `destination` `null`

#### Scenario: List in creation order, newest first

- **WHEN** guest `G1` creates `"Huế"` and then `"Đà Lạt"`, and calls `GET /trips`
- **THEN** the system answers `200` with `trips` holding 2 trips, `"Đà Lạt"` first and `"Huế"` second

#### Scenario: No trips yet

- **WHEN** guest `G1`, who has created no trip, calls `GET /trips`
- **THEN** the system answers `200` with `{ "trips": [] }`

#### Scenario: Another person's trips are not listed

- **WHEN** guest `G2` has created the trip `"Phú Quốc"` and guest `G1` has created `"Huế"`, and `G1` calls `GET /trips`
- **THEN** `trips` holds 1 trip, `"Huế"`

#### Scenario: Another person's trip is not found

- **WHEN** guest `G1` calls `GET /trips/<id of the trip of G2>`
- **THEN** the system answers `404` with `{ "statusCode": 404, "code": "RESOURCE_NOT_FOUND", "message": "Resource not found" }`

#### Scenario: Unknown and malformed ids look the same

- **WHEN** guest `G1` calls `GET /trips/3f2b8c1e-5d4a-4e6f-9a7b-1c2d3e4f5a6b`, an id no trip has, and then `GET /trips/abc`
- **THEN** both answers are `404` with code `RESOURCE_NOT_FOUND`

### Requirement: REQ-46-4 Change an own trip

WHEN the owner of a trip calls `PATCH /trips/:tripId` with at least one valid field among `name`, `dayCount` and `startDate`, the system SHALL change those fields only and answer `200` with the trip, and IF the caller does not own the trip, THEN the system SHALL answer `404` with code `RESOURCE_NOT_FOUND` and change nothing.

#### Scenario: Rename only

- **WHEN** guest `G1` owns the trip `{ "name": "Huế", "dayCount": 2, "startDate": "2027-01-15" }` and calls `PATCH` on it with `{ "name": "Huế mùa xuân" }`
- **THEN** the system answers `200` with `name` `"Huế mùa xuân"`, `dayCount` `2`, `startDate` `"2027-01-15"`, `destination.name` `"Cầu Rồng"` and an unchanged `createdAt`
- **AND** `updatedAt` is not earlier than `createdAt`

#### Scenario: More days

- **WHEN** guest `G1` calls `PATCH` on its trip of `dayCount` `2` with `{ "dayCount": 5 }`
- **THEN** the system answers `200` with `dayCount` `5` and the same `name`

#### Scenario: Clear the start date

- **WHEN** guest `G1` calls `PATCH` on its trip that has `startDate` `"2027-01-15"` with `{ "startDate": null }`
- **THEN** the system answers `200` with `startDate` `null`

#### Scenario: Another person's trip

- **WHEN** guest `G2` calls `PATCH /trips/<id of the trip "Huế" of G1>` with `{ "name": "Của tôi" }`
- **THEN** the system answers `404` with code `RESOURCE_NOT_FOUND`
- **AND** `GET` on that trip by `G1` still answers `name` `"Huế"`

### Requirement: REQ-46-5 Delete an own trip

WHEN the owner of a trip calls `DELETE /trips/:tripId`, the system SHALL delete the trip and answer `204` with an empty body, and IF the caller does not own the trip, THEN the system SHALL answer `404` with code `RESOURCE_NOT_FOUND` and delete nothing.

#### Scenario: Owner deletes

- **WHEN** guest `G1` owns the trips `"Huế"` and `"Đà Lạt"` and calls `DELETE` on `"Huế"`
- **THEN** the system answers `204`
- **AND** `GET` on `"Huế"` answers `404` with code `RESOURCE_NOT_FOUND`, and `GET /trips` holds 1 trip, `"Đà Lạt"`

#### Scenario: Deleting twice

- **WHEN** guest `G1` calls `DELETE` on a trip it has already deleted
- **THEN** the system answers `404` with code `RESOURCE_NOT_FOUND`

#### Scenario: Another person's trip

- **WHEN** guest `G2` calls `DELETE /trips/<id of the trip "Huế" of G1>`
- **THEN** the system answers `404` with code `RESOURCE_NOT_FOUND`
- **AND** `GET` on that trip by `G1` answers `200`

### Requirement: REQ-46-6 Trip endpoints need an access token

IF a call to `POST /trips`, `GET /trips`, `GET /trips/:tripId`, `PATCH /trips/:tripId` or `DELETE /trips/:tripId` has no valid access token, THEN the system SHALL answer `401` with the auth error code and SHALL NOT read or change any trip or call the map provider.

#### Scenario: No token

- **WHEN** a client calls `GET /trips` without an `Authorization` header
- **THEN** the system answers `401` with code `AUTH_REQUIRED`

#### Scenario: No token on a write

- **WHEN** a client calls `POST /trips` with `{ "destinationPlaceId": "fake-cau-rong", "dayCount": 2 }` without an `Authorization` header, or `DELETE /trips/<id of the trip of G1>` without one
- **THEN** each call answers `401` with code `AUTH_REQUIRED`, the map provider receives 0 calls, and `GET /trips` by `G1` still holds its trip

#### Scenario: Expired token

- **WHEN** a client calls `GET /trips` with an access token that expired 1 second ago
- **THEN** the system answers `401` with code `AUTH_TOKEN_EXPIRED`

### Requirement: REQ-46-7 Trips of a guest follow the sign-in

WHEN a guest that owns trips calls `POST /auth/google` with its access token, the system SHALL make every one of those trips owned by the signed-in user, with `id`, `name`, `destination`, `dayCount`, `startDate` and `createdAt` unchanged.

#### Scenario: First sign-in with a Google account

- **WHEN** guest `G1` owns the trip `{ "name": "Đà Nẵng 3 ngày", "dayCount": 3 }` with id `T1` and calls `POST /auth/google` with its access token for Google account ID `g-200`, which no user is linked to
- **THEN** `GET /trips` with the access token of that answer holds 1 trip with id `T1`, `name` `"Đà Nẵng 3 ngày"` and `dayCount` `3`

#### Scenario: Sign-in to an account that already has trips

- **WHEN** user `U1` (Google account ID `g-100`) owns the trip `"Huế"`, and guest `G2` owns the trips `"Đà Lạt"` (id `T2`) and `"Sa Pa"` (id `T3`) and calls `POST /auth/google` with its access token for `g-100`
- **THEN** `GET /trips` by `U1` holds 3 trips: `"Huế"`, and `"Đà Lạt"` and `"Sa Pa"` with ids `T2` and `T3`

#### Scenario: A signed-in user's trips do not move

- **WHEN** user `U1` owns the trip `"Huế"` and calls `POST /auth/google` with its access token for Google account ID `g-300`, which is linked to user `U3`
- **THEN** `GET /trips` with the access token of that answer holds 0 trips, and `U1` still owns `"Huế"`
