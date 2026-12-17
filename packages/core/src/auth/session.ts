import type {
  ParsedRefreshToken,
  RefreshDecision,
  SessionState,
} from './auth.types';

// Stub (L6 commit order): replaced by the implementation commit.
const notImplemented = (...args: unknown[]): never => {
  throw new Error('not implemented', { cause: args });
};

/**
 * PBI-1, PBI-5: when a refresh token issued (or rotated) at `now` stops working:
 * exactly `ttlDays` × 24 h later. The token is valid while `now < expiry`.
 */
export const refreshTokenExpiry = (now: Date, ttlDays: number): Date =>
  notImplemented(now, ttlDays);

/** PBI-5: builds the refresh token handed to the client: `<sessionId>.<secret>`. */
export const formatRefreshToken = (sessionId: string, secret: string): string =>
  notImplemented(sessionId, secret);

/**
 * PBI-5, PBI-6: splits a refresh token into session id (a UUID) and secret
 * (43 base64url characters, i.e. 32 random bytes). Returns null for anything else.
 */
export const parseRefreshToken = (token: string): ParsedRefreshToken | null =>
  notImplemented(token);

/**
 * PBI-5: decides what a refresh with a secret whose hash is `presentedHash` does
 * to `session` (undefined when no session has that id) at time `now`.
 * Order: not found, revoked, expired (`now >= expiresAt`), reused hash, rotate.
 */
export const evaluateRefresh = (
  session: SessionState | undefined,
  presentedHash: string,
  now: Date,
): RefreshDecision => notImplemented(session, presentedHash, now);
