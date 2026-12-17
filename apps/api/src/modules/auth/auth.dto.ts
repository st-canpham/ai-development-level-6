import {
  AuthErrorResponseSchema,
  GoogleSignInRequestSchema,
  LogoutRequestSchema,
  MeResponseSchema,
  RefreshRequestSchema,
  TokenPairResponseSchema,
} from '@travel/shared';
import { createZodDto } from 'nestjs-zod';

export class GoogleSignInRequestDto extends createZodDto(
  GoogleSignInRequestSchema,
) {}
// Web clients send no body at all (the token is in the cookie), and Express 5
// leaves `req.body` undefined then: read a missing body as `{}`.
export class RefreshRequestDto extends createZodDto(
  RefreshRequestSchema.default({}),
) {}
export class LogoutRequestDto extends createZodDto(
  LogoutRequestSchema.default({}),
) {}
export class TokenPairResponseDto extends createZodDto(
  TokenPairResponseSchema,
) {}
export class MeResponseDto extends createZodDto(MeResponseSchema) {}
export class AuthErrorResponseDto extends createZodDto(
  AuthErrorResponseSchema,
) {}
