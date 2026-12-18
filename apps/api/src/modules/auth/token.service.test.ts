import { createHash } from 'node:crypto';
import { decodeJwt, decodeProtectedHeader, SignJWT } from 'jose';
import { beforeEach, describe, expect, it } from 'vitest';
import type { AuthConfig, AuthPrincipal } from './auth.interface';
import { TokenService } from './token.service';

const KEY = new TextEncoder().encode('k'.repeat(32));
const OTHER_KEY = new TextEncoder().encode('o'.repeat(32));
const CONFIG: AuthConfig = {
  accessTokenTtlSeconds: 900,
  refreshTokenTtlDays: 30,
  secureCookie: false,
};
const PRINCIPAL: AuthPrincipal = {
  userId: '0b0e5d0a-4f6e-4c1e-9a7b-2f3c4d5e6f70',
  role: 'guest',
  sessionId: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
};
const ISSUED_AT = new Date('2026-01-01T10:00:00Z');
const ISSUED_AT_S = ISSUED_AT.getTime() / 1000;

const signRaw = (
  claims: Record<string, unknown>,
  key: Uint8Array = KEY,
): Promise<string> =>
  new SignJWT(claims)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt(ISSUED_AT_S)
    .setExpirationTime(ISSUED_AT_S + 900)
    .sign(key);

const base64urlJson = (value: unknown): string =>
  Buffer.from(JSON.stringify(value)).toString('base64url');

describe('REQ-13-4 TokenService access tokens', () => {
  let now: Date;
  let service: TokenService;
  const clock = () => now;

  beforeEach(() => {
    now = ISSUED_AT;
    service = new TokenService(KEY, CONFIG, clock, () => new Uint8Array(32));
  });

  it('REQ-13-4: signs an HS256 JWT with sub, role, sid, iat and exp = iat + 900', async () => {
    const token = await service.signAccessToken(PRINCIPAL);

    expect(decodeProtectedHeader(token).alg).toBe('HS256');
    expect(decodeJwt(token)).toEqual({
      sub: PRINCIPAL.userId,
      role: 'guest',
      sid: PRINCIPAL.sessionId,
      iat: ISSUED_AT_S,
      exp: ISSUED_AT_S + 900,
    });
  });

  it('REQ-13-4: uses the configured access token TTL', async () => {
    service = new TokenService(
      KEY,
      { ...CONFIG, accessTokenTtlSeconds: 60 },
      clock,
      () => new Uint8Array(32),
    );

    const token = await service.signAccessToken(PRINCIPAL);

    expect(decodeJwt(token).exp).toBe(ISSUED_AT_S + 60);
  });

  it('REQ-13-4: verifies its own token and returns the principal', async () => {
    const token = await service.signAccessToken({
      ...PRINCIPAL,
      role: 'user',
    });

    await expect(service.verifyAccessToken(token)).resolves.toEqual({
      ok: true,
      principal: { ...PRINCIPAL, role: 'user' },
    });
  });

  it('REQ-13-4: a token issued at 10:00:00 is valid at 10:14:59', async () => {
    const token = await service.signAccessToken(PRINCIPAL);
    now = new Date('2026-01-01T10:14:59Z');

    await expect(service.verifyAccessToken(token)).resolves.toEqual({
      ok: true,
      principal: PRINCIPAL,
    });
  });

  it('REQ-13-4: a token issued at 10:00:00 is expired at 10:15:00', async () => {
    const token = await service.signAccessToken(PRINCIPAL);
    now = new Date('2026-01-01T10:15:00Z');

    await expect(service.verifyAccessToken(token)).resolves.toEqual({
      ok: false,
      code: 'AUTH_TOKEN_EXPIRED',
    });
  });

  it('REQ-13-4: a token is expired a day later', async () => {
    const token = await service.signAccessToken(PRINCIPAL);
    now = new Date('2026-01-02T10:00:00Z');

    await expect(service.verifyAccessToken(token)).resolves.toEqual({
      ok: false,
      code: 'AUTH_TOKEN_EXPIRED',
    });
  });

  it('REQ-13-4: a token signed with another secret is invalid', async () => {
    const other = new TokenService(
      OTHER_KEY,
      CONFIG,
      clock,
      () => new Uint8Array(32),
    );
    const token = await other.signAccessToken(PRINCIPAL);

    await expect(service.verifyAccessToken(token)).resolves.toEqual({
      ok: false,
      code: 'AUTH_TOKEN_INVALID',
    });
  });

  it('REQ-13-4: a token whose payload was changed after signing is invalid', async () => {
    const token = await service.signAccessToken(PRINCIPAL);
    const [header, , signature] = token.split('.');
    const payload = { ...decodeJwt(token), role: 'admin' };
    const tampered = `${header}.${base64urlJson(payload)}.${signature}`;

    await expect(service.verifyAccessToken(tampered)).resolves.toEqual({
      ok: false,
      code: 'AUTH_TOKEN_INVALID',
    });
  });

  it.each(['abc', '', 'a.b.c', 'Bearer abc'])(
    'REQ-13-4: the text %j is invalid',
    async (text) => {
      await expect(service.verifyAccessToken(text)).resolves.toEqual({
        ok: false,
        code: 'AUTH_TOKEN_INVALID',
      });
    },
  );

  it.each([
    ['sid', { sub: PRINCIPAL.userId, role: 'guest' }],
    ['role', { sub: PRINCIPAL.userId, sid: PRINCIPAL.sessionId }],
    ['sub', { role: 'guest', sid: PRINCIPAL.sessionId }],
  ])(
    'REQ-13-4: a token without the %s claim is invalid',
    async (_claim, claims) => {
      const token = await signRaw(claims);

      await expect(service.verifyAccessToken(token)).resolves.toEqual({
        ok: false,
        code: 'AUTH_TOKEN_INVALID',
      });
    },
  );

  it.each([
    ['a numeric role', { sub: PRINCIPAL.userId, role: 42, sid: 'S1' }],
    ['an unknown role', { sub: PRINCIPAL.userId, role: 'root', sid: 'S1' }],
    ['a numeric sid', { sub: PRINCIPAL.userId, role: 'guest', sid: 7 }],
  ])('REQ-13-4: a token with %s is invalid', async (_label, claims) => {
    const token = await signRaw(claims);

    await expect(service.verifyAccessToken(token)).resolves.toEqual({
      ok: false,
      code: 'AUTH_TOKEN_INVALID',
    });
  });

  it('REQ-13-4: a well-formed token signed with the same key by hand is valid', async () => {
    const token = await signRaw({
      sub: PRINCIPAL.userId,
      role: 'admin',
      sid: PRINCIPAL.sessionId,
    });

    await expect(service.verifyAccessToken(token)).resolves.toEqual({
      ok: true,
      principal: { ...PRINCIPAL, role: 'admin' },
    });
  });
});

describe('REQ-13-5 TokenService refresh secrets', () => {
  it('REQ-13-5: newRefreshSecret is the base64url of 32 injected random bytes', () => {
    const sizes: number[] = [];
    const service = new TokenService(
      KEY,
      CONFIG,
      () => ISSUED_AT,
      (size) => {
        sizes.push(size);
        return Uint8Array.from({ length: size }, (_, i) => i);
      },
    );

    const secret = service.newRefreshSecret();

    expect(secret).toBe('AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8');
    expect(secret).toHaveLength(43);
    expect(sizes).toEqual([32]);
  });

  it('REQ-13-5: newRefreshSecret uses base64url, not base64', () => {
    const service = new TokenService(
      KEY,
      CONFIG,
      () => ISSUED_AT,
      (size) => Uint8Array.from({ length: size }, (_, i) => 255 - i),
    );

    expect(service.newRefreshSecret()).toBe(
      '__79_Pv6-fj39vX08_Lx8O_u7ezr6uno5-bl5OPi4eA',
    );
  });

  it('REQ-13-5: hashRefreshSecret is the hex sha256 of the secret', () => {
    const service = new TokenService(
      KEY,
      CONFIG,
      () => ISSUED_AT,
      () => new Uint8Array(32),
    );

    expect(service.hashRefreshSecret('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
    const bytes = Buffer.from(Array.from({ length: 32 }, (_, i) => i));
    const value = bytes.toString('base64url');
    expect(service.hashRefreshSecret(value)).toBe(
      createHash('sha256').update(value).digest('hex'),
    );
  });
});
