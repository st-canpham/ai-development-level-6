import type { HttpException } from '@nestjs/common';
import type { AuthErrorCode } from '@travel/shared';
import { notImplemented } from '../../common/not-implemented';

/**
 * The HTTP exception for an auth error code, with body
 * `{ statusCode, code, message }` (AuthErrorResponseSchema): `404` for
 * RESOURCE_NOT_FOUND (message "Resource not found"), `401` for every other code.
 */
export const authError = (code: AuthErrorCode): HttpException =>
  notImplemented(code);
