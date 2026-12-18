import { HttpException } from '@nestjs/common';
import { AuthErrorResponseSchema, type AuthErrorCode } from '@travel/shared';
import { describe, expect, it } from 'vitest';
import { authError } from './auth-errors';

describe('REQ-13-4 auth error responses', () => {
  it.each<AuthErrorCode>([
    'AUTH_REQUIRED',
    'AUTH_TOKEN_EXPIRED',
    'AUTH_TOKEN_INVALID',
    'GOOGLE_TOKEN_INVALID',
    'GOOGLE_EMAIL_NOT_VERIFIED',
    'REFRESH_TOKEN_INVALID',
  ])('REQ-13-4: %s is a 401 with { statusCode, code, message }', (code) => {
    const error = authError(code);

    expect(error).toBeInstanceOf(HttpException);
    expect(error.getStatus()).toBe(401);
    const body = AuthErrorResponseSchema.parse(error.getResponse());
    expect(body.statusCode).toBe(401);
    expect(body.code).toBe(code);
    expect(Object.keys(error.getResponse() as object).sort()).toEqual([
      'code',
      'message',
      'statusCode',
    ]);
  });
});

describe('REQ-13-7 resource not found response', () => {
  it('REQ-13-7: RESOURCE_NOT_FOUND is a 404 with message "Resource not found"', () => {
    const error = authError('RESOURCE_NOT_FOUND');

    expect(error).toBeInstanceOf(HttpException);
    expect(error.getStatus()).toBe(404);
    expect(error.getResponse()).toEqual({
      statusCode: 404,
      code: 'RESOURCE_NOT_FOUND',
      message: 'Resource not found',
    });
  });
});
