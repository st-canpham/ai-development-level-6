import type { TokenPairResponse } from '@travel/shared';
import type { Request, Response } from 'express';
import { notImplemented } from '../../common/not-implemented';
import type { AuthConfig, IssuedTokens } from './auth.interface';

/** True when the request has `X-Auth-Client: web`. */
export const isWebClient = (request: Request): boolean =>
  notImplemented(request);

/**
 * The refresh token of a refresh or logout request: the body field
 * `refreshToken`, else (web clients only) the `refresh_token` cookie.
 */
export const readRefreshToken = (
  request: Request,
  bodyToken: string | undefined,
): string | undefined => notImplemented(request, bodyToken);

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
): TokenPairResponse => notImplemented(request, response, tokens, config);

/** Clears the `refresh_token` cookie (Max-Age=0, Path=/auth). */
export const clearRefreshCookie = (
  response: Response,
  config: AuthConfig,
): void => notImplemented(response, config);
