import { HttpException, HttpStatus } from '@nestjs/common';
import type { AuthErrorCode } from '@travel/shared';

const MESSAGES: Record<AuthErrorCode, string> = {
  AUTH_REQUIRED: 'Sign-in required',
  AUTH_TOKEN_EXPIRED: 'Access token expired',
  AUTH_TOKEN_INVALID: 'Access token invalid',
  GOOGLE_TOKEN_INVALID: 'Google ID token invalid',
  GOOGLE_EMAIL_NOT_VERIFIED: 'Google account email not verified',
  REFRESH_TOKEN_INVALID: 'Refresh token invalid',
  RESOURCE_NOT_FOUND: 'Resource not found',
};

/**
 * The HTTP exception for an auth error code, with body
 * `{ statusCode, code, message }` (AuthErrorResponseSchema): `404` for
 * RESOURCE_NOT_FOUND (message "Resource not found"), `401` for every other code.
 */
export const authError = (code: AuthErrorCode): HttpException => {
  const statusCode =
    code === 'RESOURCE_NOT_FOUND'
      ? HttpStatus.NOT_FOUND
      : HttpStatus.UNAUTHORIZED;
  return new HttpException(
    { statusCode, code, message: MESSAGES[code] },
    statusCode,
  );
};
