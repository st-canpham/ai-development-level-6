import type {
  ParsedRefreshToken,
  RefreshDecision,
  SessionState,
} from './auth.types';

const DAY_MS = 24 * 60 * 60 * 1000;

/** A lowercase UUID (36 characters), a dot, then 43 base64url characters (32 bytes). */
const REFRESH_TOKEN_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.[\w-]{43}$/;
const SESSION_ID_LENGTH = 36;

/**
 * REQ-13-1, REQ-13-5: when a refresh token issued (or rotated) at `now` stops working:
 * exactly `ttlDays` × 24 h later. The token is valid while `now < expiry`.
 */
export const refreshTokenExpiry = (now: Date, ttlDays: number): Date =>
  new Date(now.getTime() + ttlDays * DAY_MS);

/** REQ-13-5: builds the refresh token handed to the client: `<sessionId>.<secret>`. */
export const formatRefreshToken = (sessionId: string, secret: string): string =>
  `${sessionId}.${secret}`;

/**
 * REQ-13-5, REQ-13-6: splits a refresh token into session id (a UUID) and secret
 * (43 base64url characters, i.e. 32 random bytes). Returns null for anything else.
 */
export const parseRefreshToken = (token: string): ParsedRefreshToken | null => {
  if (!REFRESH_TOKEN_PATTERN.test(token)) {
    return null;
  }
  return {
    sessionId: token.slice(0, SESSION_ID_LENGTH),
    secret: token.slice(SESSION_ID_LENGTH + 1),
  };
};

/**
 * REQ-13-5: decides what a refresh with a secret whose hash is `presentedHash` does
 * to `session` (undefined when no session has that id) at time `now`.
 * Order: not found, revoked, expired (`now >= expiresAt`), reused hash, rotate.
 */
export const evaluateRefresh = (
  session: SessionState | undefined,
  presentedHash: string,
  now: Date,
): RefreshDecision => {
  if (session === undefined) {
    return { kind: 'reject', reason: 'not_found' };
  }
  if (session.revokedAt !== null) {
    return { kind: 'reject', reason: 'revoked' };
  }
  if (now.getTime() >= session.expiresAt.getTime()) {
    return { kind: 'reject', reason: 'expired' };
  }
  if (presentedHash !== session.refreshTokenHash) {
    return { kind: 'reuse' };
  }
  return { kind: 'rotate' };
};
