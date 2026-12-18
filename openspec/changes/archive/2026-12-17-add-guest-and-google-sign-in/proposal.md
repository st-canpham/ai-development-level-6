## Why

Every Phase 1 feature (trips, day lists, routes, sharing) belongs to someone, so the app needs an identity before trips (#15) can be stored. New users must be able to plan without signing up, then keep their work with one Google sign-in; mobile apps come later, so identity must work over the HTTP API with tokens, not only web cookies. Issue #13, epic #10, milestone M1.

Spec tier: **Full** (7 requirements, new `user` and `session` tables, new auth dependency, cross-module: core, shared, db, api, web).

## What Changes

- Guest mode: `POST /auth/guest` creates a guest user and returns an access token and a refresh token, with no sign-up.
- Google sign-in: `POST /auth/google` takes a Google ID token (from the web Google button now, from the native Google SDK on mobile later), creates the user on first sign-in and reuses it after, matched by the Google account ID with a verified email.
- Guest to account: when the caller of `POST /auth/google` is a guest, everything the guest owns becomes owned by the signed-in account.
- Token pair for every client: short-lived access token (Bearer) and a rotating refresh token (`POST /auth/refresh`); `POST /auth/logout` ends the session. Web gets the refresh token in an httpOnly cookie, native clients in the response body.
- `GET /me` returns the current user's profile; protected endpoints answer `401` without a valid access token.
- Owner-only access: a resource owned by another user answers `404`, the same as a missing one. #15 and later features reuse this for trips.
- Data model: `user` (id, role, Google account ID, email, display name, avatar URL) and `session` (hashed refresh token, expiry, revocation).
- Web: sign-in and sign-out buttons, a guest session created on first use, and a non-blocking "Đăng nhập để lưu" prompt for guests.

## Capabilities

### New Capabilities

- `auth`: guest sessions, Google sign-in, moving guest data to an account, access and refresh tokens, sign-out, the current-user profile and owner-only access to resources.

### Modified Capabilities

None (no specs exist yet).

## Impact

- **packages/core**: new `auth` domain rules (session expiry, refresh-token rotation and reuse, guest merge plan, ownership check); `test` and `test:mutation` scripts come back with this first feature.
- **packages/shared**: Zod schemas for the auth requests and responses and the `me` profile.
- **packages/db**: `user` and `session` tables and a migration.
- **apps/api**: new `auth` module (controllers, guard, `@CurrentUser()`), a `GOOGLE_ID_TOKEN_VERIFIER` port with a fake for tests, CORS with credentials; new env vars `AUTH_JWT_SECRET`, `GOOGLE_OAUTH_CLIENT_ID`, `ACCESS_TOKEN_TTL_SECONDS`, `REFRESH_TOKEN_TTL_DAYS` (in `.env.example`; the user sets real values).
- **apps/web**: Google Identity Services button (script, no npm package), auth state, access token in memory, `withCredentials` calls; new env var `NEXT_PUBLIC_GOOGLE_CLIENT_ID`.
- **Dependencies**: `jose` and `cookie-parser` (+ `@types/cookie-parser`) in apps/api; `@electric-sql/pglite` (dev) in apps/api to test the Drizzle repositories without a database server; vitest and Stryker dev dependencies back in packages/core.
- **Cost**: Google Sign-In is free; no Google Maps Platform calls are added.

## Out of scope

- Sign-in with Facebook, Apple, Zalo or email magic link.
- Account deletion and data export (separate PBI, needed before public launch).
- Deleting expired guest users and their data (a scheduled cleanup job, separate PBI before launch).
- Rate limiting `POST /auth/guest` and `POST /auth/google` (separate PBI before launch).
- Trips and any other owned data: #15 adds trips and plugs them into the guest-to-account move and the owner-only check.
- Admin tools: the `admin` role exists in the data model but is set only directly in the database.
- Listing or revoking other devices' sessions.

## Unchanged behavior

- `GET /health` stays public and keeps its response (`status`, `uptimeSeconds`, `db`) and its `503` when the database is down.
- The `/map` page and the home page stay usable without signing in.
- Tests and CI still never call Google: Google ID tokens are checked through a port with a fake.
