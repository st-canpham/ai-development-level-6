# auth Specification

## Purpose

Identifies who is calling the API, as a guest who has not signed up or as a user signed in with Google, so every trip and other personal data has an owner that only that caller can reach, from the web app now and native mobile apps later.

Token pair responses (REQ-13-1, REQ-13-2 and REQ-13-5) carry `accessToken`, `accessTokenExpiresIn` (seconds), `refreshTokenExpiresAt` (ISO 8601) and `user` (`id`, `role`, `email`, `displayName`, `avatarUrl`). The refresh token is sent in the body field `refreshToken`, except for requests with the header `X-Auth-Client: web`, where it is sent only as the cookie `refresh_token` (`HttpOnly`, `SameSite=Lax`, `Path=/auth`, `Secure` outside development) and the body has no `refreshToken`.

## Requirements

### Requirement: REQ-13-1 Guest session without sign-up

WHEN a client calls `POST /auth/guest`, the system SHALL create a user with role `guest` and answer `201` with a token pair: an access token valid for 900 seconds and a refresh token valid for 30 days.

#### Scenario: Guest gets a token pair

- **WHEN** a client calls `POST /auth/guest` at 2026-01-01T00:00:00Z with no body
- **THEN** the system answers `201` with `accessTokenExpiresIn` `900`, `refreshTokenExpiresAt` `2026-01-31T00:00:00.000Z`, a non-empty `refreshToken`, and `user` `{ role: "guest", email: null, displayName: null, avatarUrl: null }` with a new UUID `id`

#### Scenario: Two guests are two users

- **WHEN** two clients each call `POST /auth/guest`
- **THEN** the two responses carry different `user.id` values

#### Scenario: Web client gets the refresh token as a cookie

- **WHEN** a client calls `POST /auth/guest` with the header `X-Auth-Client: web`
- **THEN** the response has a `Set-Cookie` header for `refresh_token` with `HttpOnly`, `SameSite=Lax`, `Path=/auth` and `Max-Age=2592000`
- **AND** the response body has no `refreshToken` field

### Requirement: REQ-13-2 Google sign-in creates or reuses a user

WHEN a client calls `POST /auth/google` with a Google ID token issued for this app's OAuth client ID with a verified email, the system SHALL answer `200` with a token pair for the user linked to that Google account ID, creating a user with role `user` on the first sign-in and reusing the same user on later sign-ins.

#### Scenario: First sign-in creates a user

- **WHEN** a client calls `POST /auth/google` with `{ "idToken": <token> }` for Google account ID `g-100`, email `an@example.com` (verified), name `An Nguyen`, picture `https://lh3.googleusercontent.com/a/an.png`, and no user is linked to `g-100`
- **THEN** the system answers `200` with `user` `{ role: "user", email: "an@example.com", displayName: "An Nguyen", avatarUrl: "https://lh3.googleusercontent.com/a/an.png" }` and a new UUID `id`

#### Scenario: Later sign-in reuses the user

- **WHEN** the user from the previous scenario has id `U1` and the client calls `POST /auth/google` again for Google account ID `g-100` with the name changed to `An N.`
- **THEN** the system answers `200` with `user.id` `U1` and `user.displayName` `An N.`
- **AND** the number of users linked to `g-100` stays `1`

#### Scenario: Unverified email is rejected

- **WHEN** a client calls `POST /auth/google` with a valid ID token whose `email_verified` is `false`
- **THEN** the system answers `401` with code `GOOGLE_EMAIL_NOT_VERIFIED` and creates no user

#### Scenario: Invalid ID token is rejected

- **WHEN** a client calls `POST /auth/google` with an ID token that has a wrong signature, an audience other than this app's OAuth client ID, or an expiry in the past
- **THEN** the system answers `401` with code `GOOGLE_TOKEN_INVALID` and creates no user

#### Scenario: Missing ID token is a validation error

- **WHEN** a client calls `POST /auth/google` with the body `{}`
- **THEN** the system answers `400`

### Requirement: REQ-13-3 Guest data moves to the signed-in account

WHEN a guest calls `POST /auth/google` with its access token, the system SHALL make every resource the guest owns owned by the signed-in user and end the guest's session.

#### Scenario: New Google account keeps the guest's id

- **WHEN** guest `G1` (with refresh token `R1`) calls `POST /auth/google` with its access token for Google account ID `g-200`, and no user is linked to `g-200`
- **THEN** the system answers `200` with `user.id` `G1` and `user.role` `user`
- **AND** every resource owned by `G1` stays owned by `G1`
- **AND** `POST /auth/refresh` with `R1` answers `401` with code `REFRESH_TOKEN_INVALID`

#### Scenario: Existing Google account receives the guest's resources

- **WHEN** guest `G2` calls `POST /auth/google` with its access token for Google account ID `g-100`, which is linked to user `U1`
- **THEN** the system answers `200` with `user.id` `U1`
- **AND** every resource owned by `G2` is owned by `U1`
- **AND** user `G2` no longer exists, so `GET /me` with `G2`'s access token answers `401` with code `AUTH_TOKEN_INVALID`

#### Scenario: A signed-in user's token does not merge accounts

- **WHEN** user `U1` (role `user`) calls `POST /auth/google` with its access token for Google account ID `g-300`, which is linked to user `U3`
- **THEN** the system answers `200` with `user.id` `U3`
- **AND** user `U1` and the resources it owns are unchanged

### Requirement: REQ-13-4 Current user profile behind a valid access token

The system SHALL answer `GET /me` with `200` and the profile (`id`, `role`, `email`, `displayName`, `avatarUrl`) of the user named by a valid `Authorization: Bearer <access token>` header, and with `401` and an error code when the header is missing, the token is not valid, or the token has expired.

#### Scenario: Valid token returns the profile

- **WHEN** user `U1` from REQ-13-2 calls `GET /me` with its access token
- **THEN** the system answers `200` with `{ id: "U1", role: "user", email: "an@example.com", displayName: "An Nguyen", avatarUrl: "https://lh3.googleusercontent.com/a/an.png" }`

#### Scenario: Missing token

- **WHEN** a client calls `GET /me` without an `Authorization` header
- **THEN** the system answers `401` with code `AUTH_REQUIRED`

#### Scenario: Token just inside and just outside its 900-second life

- **WHEN** an access token issued at 10:00:00 is used for `GET /me` at 10:14:59
- **THEN** the system answers `200`
- **WHEN** the same token is used at 10:15:00
- **THEN** the system answers `401` with code `AUTH_TOKEN_EXPIRED`

#### Scenario: Tampered or foreign token

- **WHEN** a client calls `GET /me` with an access token whose payload was changed after signing, or that was signed with another secret, or with the text `abc`
- **THEN** the system answers `401` with code `AUTH_TOKEN_INVALID`

### Requirement: REQ-13-5 Refresh token rotation

WHEN a client calls `POST /auth/refresh` with the latest refresh token of a session that has not ended and has not expired, the system SHALL answer `200` with a new token pair whose refresh token expires 30 days after the refresh, and the presented refresh token SHALL stop working.

#### Scenario: Refresh returns a new pair

- **WHEN** a client calls `POST /auth/refresh` with `{ "refreshToken": "R1" }` at 2026-01-10T00:00:00Z for a session created at 2026-01-01T00:00:00Z
- **THEN** the system answers `200` with a new `accessToken`, a `refreshToken` `R2` different from `R1`, and `refreshTokenExpiresAt` `2026-02-09T00:00:00.000Z`

#### Scenario: Reusing a rotated token ends the session

- **WHEN** `R1` was rotated to `R2` and a client calls `POST /auth/refresh` with `R1`
- **THEN** the system answers `401` with code `REFRESH_TOKEN_INVALID`
- **AND** a later `POST /auth/refresh` with `R2` also answers `401` with code `REFRESH_TOKEN_INVALID`

#### Scenario: Refresh token just inside and just outside 30 days

- **WHEN** a refresh token issued at 2026-01-01T00:00:00Z is presented at 2026-01-30T23:59:59Z
- **THEN** the system answers `200`
- **WHEN** a refresh token issued at 2026-01-01T00:00:00Z is presented at 2026-01-31T00:00:00Z
- **THEN** the system answers `401` with code `REFRESH_TOKEN_INVALID`

#### Scenario: Web client refreshes with the cookie

- **WHEN** a client calls `POST /auth/refresh` with the header `X-Auth-Client: web`, no body, and the cookie `refresh_token=R1`
- **THEN** the system answers `200`, sets the cookie `refresh_token` to a new value, and the body has no `refreshToken` field

#### Scenario: Two refreshes with the same token at once

- **WHEN** two `POST /auth/refresh` calls carry the same valid refresh token `R1` and both read the session before either stores a new hash
- **THEN** exactly one answers `200` with a new token pair and the other answers `401` with code `REFRESH_TOKEN_INVALID`
- **AND** the session is ended, so a refresh with the token from the `200` answer gets `401` with code `REFRESH_TOKEN_INVALID`

#### Scenario: Unknown or missing refresh token

- **WHEN** a client calls `POST /auth/refresh` with `{ "refreshToken": "not-a-token" }`, or with no body and no cookie
- **THEN** the system answers `401` with code `REFRESH_TOKEN_INVALID`

### Requirement: REQ-13-6 Sign-out ends the session

WHEN a client calls `POST /auth/logout` with a refresh token, the system SHALL end that token's session and answer `204`, also when the token is unknown or the session has already ended.

#### Scenario: Refresh after sign-out fails

- **WHEN** a client calls `POST /auth/logout` with `{ "refreshToken": "R1" }`
- **THEN** the system answers `204`
- **AND** `POST /auth/refresh` with `R1` answers `401` with code `REFRESH_TOKEN_INVALID`

#### Scenario: Web sign-out clears the cookie

- **WHEN** a client calls `POST /auth/logout` with the header `X-Auth-Client: web` and the cookie `refresh_token=R1`
- **THEN** the system answers `204` with a `Set-Cookie` header that clears `refresh_token` (`Max-Age=0`, `Path=/auth`)

#### Scenario: Signing out twice

- **WHEN** a client calls `POST /auth/logout` with `R1` a second time, or with `{ "refreshToken": "not-a-token" }`
- **THEN** the system answers `204`

#### Scenario: Other sessions stay signed in

- **WHEN** user `U1` has sessions with refresh tokens `R1` and `S1` on two devices and calls `POST /auth/logout` with `R1`
- **THEN** `POST /auth/refresh` with `S1` answers `200`

### Requirement: REQ-13-7 Owner-only access to resources

IF a caller requests a resource that another user owns, THEN the system SHALL answer `404` with code `RESOURCE_NOT_FOUND`, the same status, code and body as for a resource id that does not exist.

#### Scenario: Another guest's resource is not found

- **WHEN** guest `G1` requests a resource owned by guest `G2`
- **THEN** the system answers `404` with code `RESOURCE_NOT_FOUND`

#### Scenario: Missing and foreign resources look the same

- **WHEN** user `U1` requests a resource id that does not exist, and then a resource owned by user `U3`
- **THEN** both answers are `404` with the same body `{ "statusCode": 404, "code": "RESOURCE_NOT_FOUND", "message": "Resource not found" }`

#### Scenario: Owner gets the resource

- **WHEN** guest `G1` requests a resource that `G1` owns
- **THEN** the access check passes and the resource is returned
