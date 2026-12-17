import type { Principal } from '@travel/core';
import type { UserProfile } from '@travel/shared';
import type { Request } from 'express';

/** The caller named by a verified access token (`sub`, `role`, `sid`). */
export interface AuthPrincipal extends Principal {
  sessionId: string;
}

/** What AuthService hands to the transport layer after sign-in or refresh. */
export interface IssuedTokens {
  accessToken: string;
  accessTokenExpiresIn: number;
  refreshToken: string;
  refreshTokenExpiresAt: Date;
  user: UserProfile;
}

export interface AuthConfig {
  accessTokenTtlSeconds: number;
  refreshTokenTtlDays: number;
  /** `Secure` flag of the refresh cookie: true unless NODE_ENV is development. */
  secureCookie: boolean;
}

export type AccessTokenCheck =
  | { ok: true; principal: AuthPrincipal }
  | { ok: false; code: 'AUTH_TOKEN_EXPIRED' | 'AUTH_TOKEN_INVALID' };

/** Express request after AccessTokenGuard or OptionalAccessTokenGuard ran. */
export interface AuthenticatedRequest extends Request {
  principal?: AuthPrincipal;
}

/** Random bytes source, injected so tests can make refresh secrets predictable. */
export type RandomBytes = (size: number) => Uint8Array;

export const AUTH_CONFIG = Symbol('AUTH_CONFIG');
/** HS256 key (bytes of AUTH_JWT_SECRET, or random bytes outside production). */
export const AUTH_JWT_KEY = Symbol('AUTH_JWT_KEY');
export const RANDOM_BYTES = Symbol('RANDOM_BYTES');
