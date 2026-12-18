import type { GoogleIdentity } from '@travel/core';
import { describe, expect, it } from 'vitest';
import {
  FakeGoogleIdTokenVerifier,
  fakeGoogleIdToken,
} from './fake-google-id-token-verifier';

const AN: GoogleIdentity = {
  sub: 'g-100',
  email: 'an@example.com',
  emailVerified: true,
  name: 'An Nguyen',
  picture: 'https://lh3.googleusercontent.com/a/an.png',
};

const fakeOf = (value: unknown): string =>
  `fake.${Buffer.from(JSON.stringify(value)).toString('base64url')}`;

describe('REQ-13-2 fake Google ID token verifier', () => {
  const verifier = new FakeGoogleIdTokenVerifier();

  it('REQ-13-2: builds `fake.` + base64url JSON of the identity', () => {
    const token = fakeGoogleIdToken(AN);

    expect(token.startsWith('fake.')).toBe(true);
    expect(
      JSON.parse(Buffer.from(token.slice(5), 'base64url').toString('utf8')),
    ).toEqual(AN);
  });

  it('REQ-13-2: round-trips g-100 / an@example.com / An Nguyen', async () => {
    await expect(verifier.verify(fakeGoogleIdToken(AN))).resolves.toEqual(AN);
  });

  it('REQ-13-2: round-trips an unverified email and null name and picture', async () => {
    const identity: GoogleIdentity = {
      sub: 'g-300',
      email: 'ba@example.com',
      emailVerified: false,
      name: null,
      picture: null,
    };

    await expect(verifier.verify(fakeGoogleIdToken(identity))).resolves.toEqual(
      identity,
    );
  });

  it('REQ-13-2: accepts a hand-built token in the documented format', async () => {
    await expect(verifier.verify(fakeOf(AN))).resolves.toEqual(AN);
  });

  it.each([
    ['garbage text', 'garbage'],
    ['an empty string', ''],
    ['the prefix only', 'fake.'],
    ['a payload that is not base64url JSON', 'fake.!!!not-json'],
    ['another prefix', `real.${fakeOf(AN).slice(5)}`],
    ['a JWT-shaped string', 'a.b.c'],
    ['an empty object', fakeOf({})],
    ['a JSON array', fakeOf([AN])],
    ['JSON null', fakeOf(null)],
    ['a missing sub', fakeOf({ ...AN, sub: undefined })],
    ['a missing email', fakeOf({ ...AN, email: undefined })],
    ['a missing emailVerified', fakeOf({ ...AN, emailVerified: undefined })],
    ['a numeric sub', fakeOf({ ...AN, sub: 100 })],
    ['a null email', fakeOf({ ...AN, email: null })],
    ['emailVerified as a string', fakeOf({ ...AN, emailVerified: 'true' })],
    ['a numeric name', fakeOf({ ...AN, name: 1 })],
    ['a missing name', fakeOf({ ...AN, name: undefined })],
    ['a boolean picture', fakeOf({ ...AN, picture: true })],
    ['a missing picture', fakeOf({ ...AN, picture: undefined })],
  ])('REQ-13-2: rejects %s', async (_label, token) => {
    await expect(verifier.verify(token)).resolves.toBeNull();
  });
});
