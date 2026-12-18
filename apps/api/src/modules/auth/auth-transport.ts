import {
  AUTH_CLIENT_HEADER,
  AUTH_CLIENT_WEB,
  REFRESH_TOKEN_COOKIE,
  type TokenPairResponse,
} from '@travel/shared';
import type { CookieOptions, Request, Response } from 'express';
import type { AuthConfig, IssuedTokens } from './auth.interface';

const DAY_MS = 24 * 60 * 60 * 1000;

const cookieOptions = (config: AuthConfig): CookieOptions => ({
  httpOnly: true,
  sameSite: 'lax',
  path: '/auth',
  secure: config.secureCookie,
});

/** True when the request has `X-Auth-Client: web`. */
export const isWebClient = (request: Request): boolean =>
  request.get(AUTH_CLIENT_HEADER) === AUTH_CLIENT_WEB;

/**
 * The refresh token of a refresh or logout request: the body field
 * `refreshToken`, else (web clients only) the `refresh_token` cookie.
 */
export const readRefreshToken = (
  request: Request,
  bodyToken: string | undefined,
): string | undefined => {
  if (bodyToken !== undefined || !isWebClient(request)) {
    return bodyToken;
  }
  const cookies: Record<string, unknown> = request.cookies;
  const cookie = cookies[REFRESH_TOKEN_COOKIE];
  return typeof cookie === 'string' ? cookie : undefined;
};

/**
 * Sends `tokens` as the response body; for web clients the refresh token goes
 * only into the `refresh_token` cookie (HttpOnly, SameSite=Lax, Path=/auth,
 * Max-Age = refreshTokenTtlDays, Secure per config) and is left out of the body.
 */
export const sendTokens = (
  request: Request,
  response: Response,
  tokens: IssuedTokens,
  config: AuthConfig,
): TokenPairResponse => {
  const { refreshToken, refreshTokenExpiresAt, ...rest } = tokens;
  const body = {
    ...rest,
    refreshTokenExpiresAt: refreshTokenExpiresAt.toISOString(),
  };
  if (!isWebClient(request)) {
    return { ...body, refreshToken };
  }
  response.cookie(REFRESH_TOKEN_COOKIE, refreshToken, {
    ...cookieOptions(config),
    maxAge: config.refreshTokenTtlDays * DAY_MS,
  });
  return body;
};

/** Clears the `refresh_token` cookie (Max-Age=0, Path=/auth). */
export const clearRefreshCookie = (
  response: Response,
  config: AuthConfig,
): void => {
  response.cookie(REFRESH_TOKEN_COOKIE, '', {
    ...cookieOptions(config),
    maxAge: 0,
  });
};
