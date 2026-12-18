import { z } from 'zod';

/** Roles of a user. `admin` is set only directly in the database. */
export const USER_ROLES = ['guest', 'user', 'admin'] as const;
export const UserRoleSchema = z.enum(USER_ROLES);
export type UserRole = z.infer<typeof UserRoleSchema>;

/** Stable error codes of the auth API (OpenSpec change add-guest-and-google-sign-in). */
export const AUTH_ERROR_CODES = [
  'AUTH_REQUIRED',
  'AUTH_TOKEN_EXPIRED',
  'AUTH_TOKEN_INVALID',
  'GOOGLE_TOKEN_INVALID',
  'GOOGLE_EMAIL_NOT_VERIFIED',
  'REFRESH_TOKEN_INVALID',
  'RESOURCE_NOT_FOUND',
] as const;
export const AuthErrorCodeSchema = z.enum(AUTH_ERROR_CODES);
export type AuthErrorCode = z.infer<typeof AuthErrorCodeSchema>;

/** Header a client sets to `web` to get the refresh token as an httpOnly cookie. */
export const AUTH_CLIENT_HEADER = 'x-auth-client';
export const AUTH_CLIENT_WEB = 'web';
/** Cookie that carries the refresh token for web clients (path `/auth`). */
export const REFRESH_TOKEN_COOKIE = 'refresh_token';

export const UserProfileSchema = z.object({
  id: z.uuid(),
  role: UserRoleSchema,
  email: z.email().nullable(),
  displayName: z.string().min(1).max(200).nullable(),
  avatarUrl: z.url().max(2048).nullable(),
});
export type UserProfile = z.infer<typeof UserProfileSchema>;

/** `GET /me`. */
export const MeResponseSchema = UserProfileSchema;
export type MeResponse = z.infer<typeof MeResponseSchema>;

/** `POST /auth/google`: a Google ID token (JWT) from GIS on web or the Google SDK on mobile. */
export const GoogleSignInRequestSchema = z.object({
  idToken: z.string().min(1).max(4096),
});
export type GoogleSignInRequest = z.infer<typeof GoogleSignInRequestSchema>;

/**
 * `POST /auth/refresh` and `POST /auth/logout`. Native clients send the token in
 * the body; web clients (`X-Auth-Client: web`) send no body and use the cookie.
 */
export const RefreshRequestSchema = z.object({
  refreshToken: z.string().min(1).max(512).optional(),
});
export type RefreshRequest = z.infer<typeof RefreshRequestSchema>;

export const LogoutRequestSchema = RefreshRequestSchema;
export type LogoutRequest = z.infer<typeof LogoutRequestSchema>;

/** Response of `POST /auth/guest`, `POST /auth/google` and `POST /auth/refresh`. */
export const TokenPairResponseSchema = z.object({
  accessToken: z.string().min(1),
  /** Seconds until the access token expires. */
  accessTokenExpiresIn: z.number().int().positive(),
  /** Absent for web clients, which get it as the `refresh_token` cookie. */
  refreshToken: z.string().min(1).optional(),
  refreshTokenExpiresAt: z.iso.datetime(),
  user: UserProfileSchema,
});
export type TokenPairResponse = z.infer<typeof TokenPairResponseSchema>;

/** Body of every auth error (`401`, `404`). */
export const AuthErrorResponseSchema = z.object({
  statusCode: z.number().int(),
  code: AuthErrorCodeSchema,
  message: z.string().min(1),
});
export type AuthErrorResponse = z.infer<typeof AuthErrorResponseSchema>;
