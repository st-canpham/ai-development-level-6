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
export class RefreshRequestDto extends createZodDto(RefreshRequestSchema) {}
export class LogoutRequestDto extends createZodDto(LogoutRequestSchema) {}
export class TokenPairResponseDto extends createZodDto(
  TokenPairResponseSchema,
) {}
export class MeResponseDto extends createZodDto(MeResponseSchema) {}
export class AuthErrorResponseDto extends createZodDto(
  AuthErrorResponseSchema,
) {}
