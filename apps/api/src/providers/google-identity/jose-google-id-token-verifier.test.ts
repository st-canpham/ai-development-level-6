import {
  createLocalJWKSet,
  exportJWK,
  generateKeyPair,
  SignJWT,
  type CryptoKey,
  type JWTVerifyGetKey,
} from 'jose';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { JoseGoogleIdTokenVerifier } from './jose-google-id-token-verifier';

const CLIENT_ID = 'dev-client.apps.googleusercontent.com';
const KID = 'test-key-1';
const ISSUED_AT = new Date('2026-01-01T10:00:00Z');
const ISSUED_AT_S = ISSUED_AT.getTime() / 1000;
const EXPIRES_AT_S = ISSUED_AT_S + 3600;
// Google's claim names are snake_case.
const EMAIL_VERIFIED = 'email_verified';

interface TokenOptions {
  claims?: Record<string, unknown>;
  sub?: string | null;
  issuer?: string;
  audience?: string;
  expiresAt?: number;
  key?: CryptoKey;
}

describe('REQ-13-2 Google ID token verifier (jose)', () => {
  let privateKey: CryptoKey;
  let otherPrivateKey: CryptoKey;
  let keys: JWTVerifyGetKey;
  let now: Date;
  let verifier: JoseGoogleIdTokenVerifier;

  const sign = ({
    claims = {
      email: 'an@example.com',
      [EMAIL_VERIFIED]: true,
      name: 'An Nguyen',
      picture: 'https://lh3.googleusercontent.com/a/an.png',
    },
    sub = 'g-100',
    issuer = 'https://accounts.google.com',
    audience = CLIENT_ID,
    expiresAt = EXPIRES_AT_S,
    key = privateKey,
  }: TokenOptions = {}): Promise<string> => {
    const jwt = new SignJWT(claims)
      .setProtectedHeader({ alg: 'RS256', kid: KID })
      .setIssuer(issuer)
      .setAudience(audience)
      .setIssuedAt(ISSUED_AT_S)
      .setExpirationTime(expiresAt);
    return (sub === null ? jwt : jwt.setSubject(sub)).sign(key);
  };

  beforeAll(async () => {
    const pair = await generateKeyPair('RS256');
    const other = await generateKeyPair('RS256');
    privateKey = pair.privateKey;
    otherPrivateKey = other.privateKey;
    const jwk = await exportJWK(pair.publicKey);
    keys = createLocalJWKSet({
      keys: [{ ...jwk, kid: KID, alg: 'RS256', use: 'sig' }],
    });
  });

  beforeEach(() => {
    now = new Date('2026-01-01T10:05:00Z');
    verifier = new JoseGoogleIdTokenVerifier(CLIENT_ID, keys, () => now);
  });

  it('REQ-13-2: returns the identity of a valid token for this client ID', async () => {
    await expect(verifier.verify(await sign())).resolves.toEqual({
      sub: 'g-100',
      email: 'an@example.com',
      emailVerified: true,
      name: 'An Nguyen',
      picture: 'https://lh3.googleusercontent.com/a/an.png',
    });
  });

  it('REQ-13-2: accepts the issuer spelling without https', async () => {
    const token = await sign({ issuer: 'accounts.google.com' });

    await expect(verifier.verify(token)).resolves.toMatchObject({
      sub: 'g-100',
    });
  });

  it('REQ-13-2: reports email_verified false (checked later by the service)', async () => {
    const token = await sign({
      claims: { email: 'an@example.com', [EMAIL_VERIFIED]: false },
    });

    await expect(verifier.verify(token)).resolves.toEqual({
      sub: 'g-100',
      email: 'an@example.com',
      emailVerified: false,
      name: null,
      picture: null,
    });
  });

  it('REQ-13-2: gives null name and picture when the token has none', async () => {
    const token = await sign({
      claims: { email: 'an@example.com', [EMAIL_VERIFIED]: true },
    });

    await expect(verifier.verify(token)).resolves.toEqual({
      sub: 'g-100',
      email: 'an@example.com',
      emailVerified: true,
      name: null,
      picture: null,
    });
  });

  it('REQ-13-2: is valid one second before the expiry at the injected clock', async () => {
    now = new Date((EXPIRES_AT_S - 1) * 1000);

    await expect(verifier.verify(await sign())).resolves.toMatchObject({
      sub: 'g-100',
    });
  });

  it('REQ-13-2: is invalid at the expiry at the injected clock', async () => {
    now = new Date(EXPIRES_AT_S * 1000);

    await expect(verifier.verify(await sign())).resolves.toBeNull();
  });

  it('REQ-13-2: rejects an audience other than this client ID', async () => {
    const token = await sign({ audience: 'other.apps.googleusercontent.com' });

    await expect(verifier.verify(token)).resolves.toBeNull();
  });

  it.each(['https://evil.example', 'https://accounts.google.com/', ''])(
    'REQ-13-2: rejects the issuer %j',
    async (issuer) => {
      await expect(verifier.verify(await sign({ issuer }))).resolves.toBeNull();
    },
  );

  it('REQ-13-2: rejects a token signed with another key (wrong signature)', async () => {
    const token = await sign({ key: otherPrivateKey });

    await expect(verifier.verify(token)).resolves.toBeNull();
  });

  it('REQ-13-2: rejects a token without sub', async () => {
    await expect(
      verifier.verify(await sign({ sub: null })),
    ).resolves.toBeNull();
  });

  it('REQ-13-2: rejects a token without email', async () => {
    const token = await sign({ claims: { [EMAIL_VERIFIED]: true } });

    await expect(verifier.verify(token)).resolves.toBeNull();
  });

  it.each(['abc', '', 'a.b.c'])(
    'REQ-13-2: rejects the text %j',
    async (text) => {
      await expect(verifier.verify(text)).resolves.toBeNull();
    },
  );
});
