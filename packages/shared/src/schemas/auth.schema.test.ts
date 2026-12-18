import { describe, expect, it } from 'vitest';
import {
  AUTH_CLIENT_HEADER,
  AUTH_CLIENT_WEB,
  AUTH_ERROR_CODES,
  AuthErrorCodeSchema,
  AuthErrorResponseSchema,
  GoogleSignInRequestSchema,
  LogoutRequestSchema,
  MeResponseSchema,
  REFRESH_TOKEN_COOKIE,
  RefreshRequestSchema,
  TokenPairResponseSchema,
  USER_ROLES,
  UserProfileSchema,
  UserRoleSchema,
} from './auth.schema';

const GUEST = {
  id: '0b0e5d0a-4f6e-4c1e-9a7b-2f3c4d5e6f70',
  role: 'guest',
  email: null,
  displayName: null,
  avatarUrl: null,
};
const AN = {
  id: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
  role: 'user',
  email: 'an@example.com',
  displayName: 'An Nguyen',
  avatarUrl: 'https://lh3.googleusercontent.com/a/an.png',
};
const PAIR = {
  accessToken: 'header.payload.signature',
  accessTokenExpiresIn: 900,
  refreshToken: `${GUEST.id}.AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8`,
  refreshTokenExpiresAt: '2026-01-31T00:00:00.000Z',
  user: GUEST,
};

describe('REQ-13-1 REQ-13-2 auth constants', () => {
  it('REQ-13-1: names the web client header, its value and the refresh cookie', () => {
    expect(AUTH_CLIENT_HEADER).toBe('x-auth-client');
    expect(AUTH_CLIENT_WEB).toBe('web');
    expect(REFRESH_TOKEN_COOKIE).toBe('refresh_token');
  });

  it('REQ-13-1: has the roles guest, user and admin', () => {
    expect(USER_ROLES).toEqual(['guest', 'user', 'admin']);
    expect(UserRoleSchema.safeParse('guest').success).toBe(true);
    expect(UserRoleSchema.safeParse('user').success).toBe(true);
    expect(UserRoleSchema.safeParse('admin').success).toBe(true);
    expect(UserRoleSchema.safeParse('owner').success).toBe(false);
    expect(UserRoleSchema.safeParse('Guest').success).toBe(false);
  });

  it('REQ-13-4: has every auth error code of the spec', () => {
    expect(AUTH_ERROR_CODES).toEqual([
      'AUTH_REQUIRED',
      'AUTH_TOKEN_EXPIRED',
      'AUTH_TOKEN_INVALID',
      'GOOGLE_TOKEN_INVALID',
      'GOOGLE_EMAIL_NOT_VERIFIED',
      'REFRESH_TOKEN_INVALID',
      'RESOURCE_NOT_FOUND',
    ]);
    expect(AuthErrorCodeSchema.safeParse('FORBIDDEN').success).toBe(false);
  });
});

describe('REQ-13-2 GoogleSignInRequestSchema', () => {
  it.each([1, 4096])(
    'REQ-13-2: accepts an idToken of %i characters',
    (size) => {
      expect(
        GoogleSignInRequestSchema.safeParse({ idToken: 'a'.repeat(size) })
          .success,
      ).toBe(true);
    },
  );

  it.each([
    ['{}', {}],
    ['an empty idToken', { idToken: '' }],
    ['an idToken of 4097 characters', { idToken: 'a'.repeat(4097) }],
    ['a numeric idToken', { idToken: 123 }],
    ['a null idToken', { idToken: null }],
  ])('REQ-13-2: rejects %s', (_label, body) => {
    expect(GoogleSignInRequestSchema.safeParse(body).success).toBe(false);
  });
});

describe('REQ-13-5 REQ-13-6 RefreshRequestSchema and LogoutRequestSchema', () => {
  it.each([
    ['no body field (web clients use the cookie)', {}],
    ['a 1-character token', { refreshToken: 'R' }],
    ['a 512-character token', { refreshToken: 'a'.repeat(512) }],
  ])('REQ-13-5: accepts %s', (_label, body) => {
    expect(RefreshRequestSchema.safeParse(body).success).toBe(true);
    expect(LogoutRequestSchema.safeParse(body).success).toBe(true);
  });

  it.each([
    ['an empty token', { refreshToken: '' }],
    ['a 513-character token', { refreshToken: 'a'.repeat(513) }],
    ['a numeric token', { refreshToken: 1 }],
  ])('REQ-13-5: rejects %s', (_label, body) => {
    expect(RefreshRequestSchema.safeParse(body).success).toBe(false);
    expect(LogoutRequestSchema.safeParse(body).success).toBe(false);
  });
});

describe('REQ-13-4 UserProfileSchema and MeResponseSchema', () => {
  it('REQ-13-4: accepts a guest with null email, name and avatar', () => {
    expect(MeResponseSchema.parse(GUEST)).toEqual(GUEST);
  });

  it('REQ-13-4: accepts a Google user profile', () => {
    expect(UserProfileSchema.parse(AN)).toEqual(AN);
  });

  it.each([
    ['a non-UUID id', { ...AN, id: 'U1' }],
    ['an unknown role', { ...AN, role: 'owner' }],
    ['an invalid email', { ...AN, email: 'an-at-example.com' }],
    ['a missing email', { ...GUEST, email: undefined }],
    ['an empty display name', { ...AN, displayName: '' }],
    ['a 201-character display name', { ...AN, displayName: 'a'.repeat(201) }],
    ['an avatar that is not a URL', { ...AN, avatarUrl: 'an.png' }],
    [
      'an avatar URL of 2049 characters',
      { ...AN, avatarUrl: `https://a.example/${'a'.repeat(2049 - 18)}` },
    ],
  ])('REQ-13-4: rejects %s', (_label, profile) => {
    expect(UserProfileSchema.safeParse(profile).success).toBe(false);
  });

  it('REQ-13-4: accepts a 200-character display name and a 2048-character avatar URL', () => {
    const avatarUrl = `https://a.example/${'a'.repeat(2048 - 18)}`;

    expect(avatarUrl).toHaveLength(2048);
    expect(
      UserProfileSchema.safeParse({
        ...AN,
        displayName: 'a'.repeat(200),
        avatarUrl,
      }).success,
    ).toBe(true);
  });
});

describe('REQ-13-1 REQ-13-5 TokenPairResponseSchema', () => {
  it('REQ-13-1: accepts a native client pair with refreshToken', () => {
    expect(TokenPairResponseSchema.parse(PAIR)).toEqual(PAIR);
  });

  it('REQ-13-1: accepts a web client pair without refreshToken', () => {
    const webPair = {
      accessToken: PAIR.accessToken,
      accessTokenExpiresIn: PAIR.accessTokenExpiresIn,
      refreshTokenExpiresAt: PAIR.refreshTokenExpiresAt,
      user: PAIR.user,
    };

    expect(TokenPairResponseSchema.parse(webPair)).toEqual(webPair);
  });

  it.each([
    ['an empty accessToken', { ...PAIR, accessToken: '' }],
    ['accessTokenExpiresIn 0', { ...PAIR, accessTokenExpiresIn: 0 }],
    [
      'a fractional accessTokenExpiresIn',
      { ...PAIR, accessTokenExpiresIn: 1.5 },
    ],
    ['an empty refreshToken', { ...PAIR, refreshToken: '' }],
    ['a date-only expiry', { ...PAIR, refreshTokenExpiresAt: '2026-01-31' }],
    ['a non-ISO expiry', { ...PAIR, refreshTokenExpiresAt: 'tomorrow' }],
    ['a missing user', { ...PAIR, user: undefined }],
  ])('REQ-13-5: rejects %s', (_label, pair) => {
    expect(TokenPairResponseSchema.safeParse(pair).success).toBe(false);
  });

  it('REQ-13-5: accepts accessTokenExpiresIn 1', () => {
    expect(
      TokenPairResponseSchema.safeParse({ ...PAIR, accessTokenExpiresIn: 1 })
        .success,
    ).toBe(true);
  });
});

describe('REQ-13-7 AuthErrorResponseSchema', () => {
  it('REQ-13-7: accepts the 404 RESOURCE_NOT_FOUND body', () => {
    const body = {
      statusCode: 404,
      code: 'RESOURCE_NOT_FOUND',
      message: 'Resource not found',
    };

    expect(AuthErrorResponseSchema.parse(body)).toEqual(body);
  });

  it.each([
    ['an unknown code', { statusCode: 401, code: 'NOPE', message: 'x' }],
    [
      'an empty message',
      { statusCode: 401, code: 'AUTH_REQUIRED', message: '' },
    ],
    [
      'a fractional status',
      { statusCode: 401.5, code: 'AUTH_REQUIRED', message: 'x' },
    ],
  ])('REQ-13-4: rejects %s', (_label, body) => {
    expect(AuthErrorResponseSchema.safeParse(body).success).toBe(false);
  });
});
