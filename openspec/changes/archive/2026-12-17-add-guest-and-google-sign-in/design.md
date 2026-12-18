## Context

See proposal.md (Why). What exists today and shapes the design:

- No tables yet (`packages/db` has only the PostGIS migration).
- CI has no PostgreSQL: unit, e2e and mutation tests run without a database. (Later in this PR the browser e2e job added a PostGIS service; the tests above still run without one.)
- The web calls the API from the browser with axios; CORS allows one origin, no credentials.
- Native mobile apps come later, so every rule must be reachable over HTTP.

## Goals / Non-Goals

**Goals:**

- One auth API and one token pair for web and native; only the refresh-token transport differs.
- Identity rules (expiry, rotation, merge plan, ownership) live in `packages/core` as pure functions.
- Owned data in later features keeps a single `owner_id → user.id`, for guests and signed-in users alike.
- Tests and CI never call Google and need no database server.

**Non-Goals:**

- Session management UI, other providers, account deletion, guest cleanup, rate limiting (proposal "Out of scope").
- Server-rendered signed-in pages: pages that need the user are client components calling the API.

## Design at a glance

| Topic | Choice | Rejected |
| --- | --- | --- |
| Google sign-in | Client gets a Google **ID token** (GIS button on web, Google SDK on mobile); API verifies it with `jose` against Google's JWKS | Auth.js in web (session lives in Next.js, mobile needs a 2nd path); passport-google redirect flow (needs client secret + callback URL per port, no native SDK fit); `google-auth-library` (heavier, `jose` also signs our tokens) |
| Access token | JWT HS256, 900 s, `Authorization: Bearer` | Server session on every request |
| Refresh token | Opaque `<sessionId>.<secret>`, only `sha256(secret)` stored in `sessions`, rotated on every use, 30 days sliding | JWT refresh token (cannot be revoked without a table anyway) |
| Web transport | Refresh token in `HttpOnly` cookie, access token in memory | `localStorage` (readable by injected scripts) |
| Guest | A `users` row with role `guest` | Separate guest workspace copied on sign-in (two ownership models) |
| Merge | Upgrade the guest row, or transfer its rows to the existing user | Always copy data |
| Foreign resource | `404 RESOURCE_NOT_FOUND`, same as a missing id | `403` (reveals the id exists) |
| Tests without DB | In-memory repositories; Drizzle repositories tested on PGlite | Postgres service in CI (changes required checks) |

### Components

```mermaid
flowchart LR
  subgraph Clients
    Web["apps/web<br/>GIS button · AuthProvider · ApiService"]
    Mobile["Mobile app (later)<br/>Google SDK"]
  end

  subgraph API["apps/api · AuthModule"]
    Ctrl["AuthController /auth/*<br/>MeController /me"]
    Guard["AccessTokenGuard<br/>@CurrentUser()"]
    Svc["AuthService"]
    Tok["TokenService (jose)"]
  end

  Core["packages/core/auth<br/>evaluateRefresh · planGuestMerge<br/>checkOwnership · refreshTokenExpiry"]

  subgraph Ports
    Verifier["GOOGLE_ID_TOKEN_VERIFIER"]
    Repos["USER_REPOSITORY<br/>SESSION_REPOSITORY"]
    Transfers["OWNED_RESOURCE_TRANSFERS<br/>(trips from #15)"]
  end

  Google[("Google JWKS")]
  Fake["Fake verifier<br/>(explicit opt-in · tests · dev)"]
  PG[("PostgreSQL<br/>users · sessions")]
  Mem["In-memory repos<br/>(tests)"]

  Web -- "Bearer + refresh cookie" --> Ctrl
  Mobile -- "Bearer + refresh in body" --> Ctrl
  Ctrl --> Guard
  Ctrl --> Svc
  Svc --> Core
  Svc --> Tok
  Svc --> Verifier
  Svc --> Repos
  Svc --> Transfers
  Verifier --> Google
  Verifier -.-> Fake
  Repos --> PG
  Repos -.-> Mem
```

Dashed lines are the test doubles.

## Flows

### 1. Guest starts without sign-up (PBI-1)

```mermaid
sequenceDiagram
  autonumber
  participant W as Web
  participant A as API
  participant DB as DB
  W->>A: POST /auth/guest (X-Auth-Client web)
  A->>DB: insert user role guest
  A->>DB: insert session (hash of secret, expires now + 30 d)
  A-->>W: 201 accessToken (900 s) + user
  Note over W,A: Set-Cookie refresh_token (HttpOnly, SameSite Lax, Path /auth)
  W->>W: keep access token in memory
```

The web creates the guest session on the first action that needs an owner (from #15 on), not on page load.

### 2. Google sign-in and guest merge (PBI-2, PBI-3)

```mermaid
sequenceDiagram
  autonumber
  participant W as Web
  participant G as Google (GIS)
  participant A as API
  participant DB as DB
  W->>G: user clicks "Sign in with Google"
  G-->>W: Google ID token
  W->>A: POST /auth/google idToken (+ guest Bearer if any)
  A->>A: verify signature, iss, aud, exp
  alt token invalid
    A-->>W: 401 GOOGLE_TOKEN_INVALID
  else email not verified
    A-->>W: 401 GOOGLE_EMAIL_NOT_VERIFIED
  else valid
    A->>DB: find user by google_sub
    A->>A: planGuestMerge (see next diagram)
    A->>DB: apply plan in one transaction<br/>(revoke guest sessions, link profile)
    A->>DB: create new session
    A-->>W: 200 token pair + user
  end
```

### 3. Merge decision (PBI-3)

```mermaid
flowchart TD
  Start["POST /auth/google<br/>with a verified Google ID token"] --> IsGuest{"Caller sends a<br/>guest access token?"}
  IsGuest -- "no (none, or role user)" --> Known{"User with this<br/>google_sub exists?"}
  Known -- yes --> Reuse["Reuse that user<br/>update name and avatar"]
  Known -- no --> Create["Create user role user"]
  IsGuest -- yes --> Linked{"User with this<br/>google_sub exists?"}
  Linked -- "no" --> Upgrade["UPGRADE<br/>guest row becomes role user<br/>same id, data stays in place"]
  Linked -- "yes (user U)" --> Transfer["TRANSFER<br/>move every owned row G to U<br/>delete guest G (sessions cascade)"]
  Upgrade --> End["End guest session<br/>new session for the user"]
  Transfer --> End
```

### 4. Calling a protected endpoint and refreshing (PBI-4, PBI-5)

```mermaid
sequenceDiagram
  autonumber
  participant W as Web
  participant A as API
  participant DB as DB
  W->>A: GET /me (Bearer access token)
  alt no header
    A-->>W: 401 AUTH_REQUIRED
  else bad signature or user gone
    A-->>W: 401 AUTH_TOKEN_INVALID
  else expired (now >= iat + 900 s)
    A-->>W: 401 AUTH_TOKEN_EXPIRED
    W->>A: POST /auth/refresh (cookie refresh_token)
    A->>DB: load session by id, compare hash
    A->>DB: store new hash, expires now + 30 d
    A-->>W: 200 new access token + Set-Cookie new refresh token
    W->>A: retry GET /me once
    A-->>W: 200 profile
  else valid
    A-->>W: 200 profile
  end
```

The web keeps one in-flight refresh promise, so two tabs never present the same refresh token twice.

### 5. Session lifecycle (PBI-5, PBI-6)

```mermaid
stateDiagram-v2
  [*] --> Active: guest start or Google sign-in
  Active --> Active: refresh with latest token, new secret, expiry now + 30 d
  Active --> Ended: logout
  Active --> Ended: a rotated (old) token is reused
  Active --> Ended: guest merged into an account
  Active --> Expired: 30 days without refresh
  Ended --> [*]
  Expired --> [*]
```

Any refresh on an `Ended` or `Expired` session, or with an unknown token, answers `401 REFRESH_TOKEN_INVALID`. Logout always answers `204`.

## Data model

```mermaid
erDiagram
  USERS ||--o{ SESSIONS : "has"
  USERS ||--o{ OWNED_ROWS : "owns (trips from #15)"
  USERS {
    uuid id PK
    enum role "guest | user | admin"
    text google_sub UK "null for guests"
    text email "null for guests"
    text display_name
    text avatar_url
    timestamptz created_at
    timestamptz updated_at
  }
  SESSIONS {
    uuid id PK
    uuid user_id FK "on delete cascade"
    text refresh_token_hash "sha256 of the secret"
    timestamptz expires_at
    timestamptz revoked_at "null while active"
    timestamptz created_at
    timestamptz last_used_at
  }
  OWNED_ROWS {
    uuid id PK
    uuid owner_id FK "users.id"
  }
```

Name and avatar come from the user's own Google account (Sign-In), not from Google Maps, so the Maps caching rule does not apply.

## Tokens

| | Access token | Refresh token |
| --- | --- | --- |
| Format | JWT HS256: `sub`, `role`, `sid`, `iat`, `exp` | `<sessionId>.<32 random bytes base64url>` |
| Life | 900 s (`ACCESS_TOKEN_TTL_SECONDS`) | 30 days, sliding (`REFRESH_TOKEN_TTL_DAYS`) |
| Server keeps | nothing (signed with `AUTH_JWT_SECRET`) | `sha256(secret)` in `sessions` |
| Web keeps | memory | cookie `refresh_token`: `HttpOnly`, `SameSite=Lax`, `Path=/auth`, `Secure` outside development |
| Native keeps | memory | body field `refreshToken` (secure storage on device) |

Web and API sit on the same site (`localhost:3000`/`:3001`, later `app.` and `api.` of one domain), so the `Lax` cookie travels with `withCredentials`. CORS: `credentials: true`, one `CORS_ORIGIN`, never `*`.

## Endpoints and error codes

| Endpoint | Auth | Success | Errors |
| --- | --- | --- | --- |
| `POST /auth/guest` | none | `201` token pair | - |
| `POST /auth/google` | optional guest Bearer | `200` token pair | `400` body, `401 GOOGLE_TOKEN_INVALID`, `401 GOOGLE_EMAIL_NOT_VERIFIED` |
| `POST /auth/refresh` | refresh token (body or cookie) | `200` token pair | `401 REFRESH_TOKEN_INVALID` |
| `POST /auth/logout` | refresh token (body or cookie) | `204` | - |
| `GET /me` | Bearer | `200` profile | `401 AUTH_REQUIRED`, `AUTH_TOKEN_EXPIRED`, `AUTH_TOKEN_INVALID` |
| owned resources (#15+) | Bearer | `200` | `404 RESOURCE_NOT_FOUND` |

## Decisions (details)

1. **Verify ID tokens in the API.** Checks: signature (Google JWKS, cached by `createRemoteJWKSet`), `iss` is `accounts.google.com` or `https://accounts.google.com`, `aud` = `GOOGLE_OAUTH_CLIENT_ID`, `exp`. Users are matched by `sub` (stable when the email changes). No client secret needed. The verifier is a port in `apps/api/src/providers/google-identity`, like `MAP_PROVIDER`; the fake accepts only tokens made by `fakeGoogleIdToken(identity)`: `fake.` followed by the identity as base64url JSON. The fake is chosen only with `AUTH_FAKE_GOOGLE_VERIFIER=true` (local dev, api tests, browser e2e), which production rejects; without it the API needs `GOOGLE_OAUTH_CLIENT_ID` to start (changed after review: a missing client ID used to select the fake).
2. **Rotation with reuse detection.** One row per device session holds only the latest hash. A mismatching secret for an existing session means an old token was reused, so the session ends for both holders. The update is a compare-and-set on the stored hash (`WHERE id = ? AND refresh_token_hash = ? AND revoked_at IS NULL`): when two calls race with the same token, the one that changes no row is treated as reuse.
3. **Merge in one transaction.** Upgrade (`UserRepository.upgradeGuest`) revokes the guest's sessions and links the Google profile in one transaction; transfer (`mergeGuestInto`) runs the transfers, deletes the guest and links the profile to the existing user in one transaction. If a step fails, for example two guests signing in with the same new Google account at once (unique `google_sub`), nothing changes and the guest stays signed in. Only the new session is opened after the transaction. Transfer handlers are a Nest multi-provider (`OWNED_RESOURCE_TRANSFERS`), each running `UPDATE ... SET owner_id = U WHERE owner_id = G`. This change ships with none and tests with a fake; #15 adds trips.
4. **Ownership.** `checkOwnership(ownerId | undefined, principal)` in core returns `ok` or `RESOURCE_NOT_FOUND`; the API helper `assertOwned()` throws `NotFoundException({ code, message: 'Resource not found' })`.
5. **Guard per route, not global.** `/health` stays public without changes.
6. **Deterministic tests.** `CLOCK` and `RANDOM_BYTES` providers in the API; core functions take `now` as an argument.
7. **Storage tests.** Drizzle repositories run on `@electric-sql/pglite` with the auth migration SQL (PGlite has no PostGIS, so that migration is skipped). This keeps them inside Stryker's `mutate` set without new exclusions.
8. **Web.** GIS loaded with `next/script` (no npm package), `NEXT_PUBLIC_GOOGLE_CLIENT_ID` (public). Axios sends `X-Auth-Client: web`, `withCredentials`, the Bearer header, and retries once after a refresh. Header: Google button, avatar menu with sign-out, dismissible "Đăng nhập để lưu" banner for guests. The web only reacts to status codes and `user.role`; it re-implements no rule.

## Risks / Trade-offs

| Risk | Mitigation |
| --- | --- |
| Google JWKS unreachable | Keys cached, refetched on unknown `kid`; failure answers `401 GOOGLE_TOKEN_INVALID` (not logged yet: follow-up with the observability work); signed-in users unaffected |
| Guest rows pile up | Guest session only on the first owning action; cleanup job and rate limit are follow-up PBIs before launch |
| `AUTH_JWT_SECRET` leaks | At least 32 chars (env validation), only in `apps/api/.env`; rotating it signs everyone out within 900 s |
| Access token valid up to 900 s after logout or merge | Accepted: access tokens are stateless (no session lookup per request). `GET /me` loads the user, so a deleted guest gets `401 AUTH_TOKEN_INVALID` at once; owner checks compare ids only |
| Web and API on different sites in a deployment | Constraint: one registrable domain for both; native clients unaffected |
| PGlite differs from PostgreSQL + PostGIS | Only plain tables are tested there; the real DB runs in `pnpm dev`, the devcontainer and the browser e2e job |
| Two tabs refresh at once | One in-flight refresh promise in the web |

## Migration Plan

1. Merge with the new migration; run `pnpm --filter @travel/db db:migrate` (worktrees: `pnpm wt:setup`).
2. The user creates a Web OAuth client ID in the dev Google Cloud project (JavaScript origins `http://localhost:3000` and the worktree ports in use) and sets `GOOGLE_OAUTH_CLIENT_ID`, `AUTH_JWT_SECRET` in `apps/api/.env` and `NEXT_PUBLIC_GOOGLE_CLIENT_ID` in `apps/web/.env.local`. Without a client ID, local dev sets `AUTH_FAKE_GOOGLE_VERIFIER=true` in its own env file (commented out in `apps/api/.env.example`, so a deploy that copies the example never turns it on) to use the fake verifier, and the web hides the Google button.
3. Rollback: revert the PR and drop `sessions` and `users` (nothing else references them yet).
