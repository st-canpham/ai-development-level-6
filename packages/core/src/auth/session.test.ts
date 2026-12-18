import { describe, expect, it } from 'vitest';
import type { SessionState } from './auth.types';
import {
  evaluateRefresh,
  formatRefreshToken,
  parseRefreshToken,
  refreshTokenExpiry,
} from './session';

const SESSION_ID = '0b0e5d0a-4f6e-4c1e-9a7b-2f3c4d5e6f70';
const base64urlOf = (byteAt: (index: number) => number): string =>
  Buffer.from(Array.from({ length: 32 }, (_, i) => byteAt(i))).toString(
    'base64url',
  );
// 32 bytes 0..31 as base64url (43 characters).
const SECRET = base64urlOf((i) => i);
// 32 bytes 255..224 as base64url: uses `-` and `_`.
const SECRET_URL_CHARS = base64urlOf((i) => 255 - i);

describe('REQ-13-1 REQ-13-5 refresh token expiry', () => {
  it('REQ-13-1: a token issued at 2026-01-01T00:00:00Z with 30 days expires at 2026-01-31T00:00:00.000Z', () => {
    expect(
      refreshTokenExpiry(new Date('2026-01-01T00:00:00Z'), 30).toISOString(),
    ).toBe('2026-01-31T00:00:00.000Z');
  });

  it('REQ-13-5: a rotation at 2026-01-10T00:00:00Z expires at 2026-02-09T00:00:00.000Z', () => {
    expect(
      refreshTokenExpiry(new Date('2026-01-10T00:00:00Z'), 30).toISOString(),
    ).toBe('2026-02-09T00:00:00.000Z');
  });

  it('REQ-13-5: adds exactly ttlDays x 24 h, keeping milliseconds', () => {
    expect(
      refreshTokenExpiry(new Date('2026-03-28T12:34:56.789Z'), 1).toISOString(),
    ).toBe('2026-03-29T12:34:56.789Z');
    expect(
      refreshTokenExpiry(new Date('2026-03-28T12:34:56.789Z'), 7).toISOString(),
    ).toBe('2026-04-04T12:34:56.789Z');
  });

  it('REQ-13-5: does not change the given date', () => {
    const now = new Date('2026-01-01T00:00:00Z');

    refreshTokenExpiry(now, 30);

    expect(now.toISOString()).toBe('2026-01-01T00:00:00.000Z');
  });
});

describe('REQ-13-5 refresh token format', () => {
  it('REQ-13-5: formats `<sessionId>.<secret>`', () => {
    expect(formatRefreshToken(SESSION_ID, SECRET)).toBe(
      `${SESSION_ID}.${SECRET}`,
    );
  });

  it('REQ-13-5: parses a token into session id and secret', () => {
    expect(parseRefreshToken(`${SESSION_ID}.${SECRET}`)).toEqual({
      sessionId: SESSION_ID,
      secret: SECRET,
    });
  });

  it('REQ-13-5: accepts the base64url characters `-` and `_` in the secret', () => {
    expect(parseRefreshToken(`${SESSION_ID}.${SECRET_URL_CHARS}`)).toEqual({
      sessionId: SESSION_ID,
      secret: SECRET_URL_CHARS,
    });
  });

  it('REQ-13-5: parses what it formats', () => {
    const otherId = 'f47ac10b-58cc-4372-a567-0e02b2c3d479';

    expect(parseRefreshToken(formatRefreshToken(otherId, SECRET))).toEqual({
      sessionId: otherId,
      secret: SECRET,
    });
  });

  it.each([
    ['an empty string', ''],
    ['the spec example not-a-token', 'not-a-token'],
    ['no dot', `${SESSION_ID}${SECRET}`],
    ['only a session id', SESSION_ID],
    ['only a dot and a secret', `.${SECRET}`],
    ['a session id and an empty secret', `${SESSION_ID}.`],
    ['a non-UUID session id', `not-a-uuid.${SECRET}`],
    ['a session id one character short', `${SESSION_ID.slice(1)}.${SECRET}`],
    [
      'a session id with a non-hex character',
      `${SESSION_ID.slice(0, -1)}g.${SECRET}`,
    ],
    [
      'a session id without dashes',
      `${SESSION_ID.replaceAll('-', '')}.${SECRET}`,
    ],
    ['a 42-character secret', `${SESSION_ID}.${SECRET.slice(0, 42)}`],
    ['a 44-character secret', `${SESSION_ID}.${SECRET}A`],
    ['a secret with `+`', `${SESSION_ID}.+${SECRET.slice(1)}`],
    ['a secret with `/`', `${SESSION_ID}./${SECRET.slice(1)}`],
    ['a secret with `=`', `${SESSION_ID}.${SECRET.slice(0, 42)}=`],
    ['a secret with a space', `${SESSION_ID}. ${SECRET.slice(1)}`],
    ['an extra dot at the end', `${SESSION_ID}.${SECRET}.`],
    ['an extra dot and part', `${SESSION_ID}.${SECRET}.${SECRET}`],
    ['two session ids', `${SESSION_ID}.${SESSION_ID}.${SECRET}`],
    ['a leading character', `x${SESSION_ID}.${SECRET}`],
    ['a leading space', ` ${SESSION_ID}.${SECRET}`],
    ['a trailing newline', `${SESSION_ID}.${SECRET}\n`],
  ])('REQ-13-5: rejects %s', (_label, token) => {
    expect(parseRefreshToken(token)).toBeNull();
  });
});

describe('REQ-13-5 refresh decision', () => {
  const EXPIRES_AT = new Date('2026-01-31T00:00:00Z');
  const session = (overrides: Partial<SessionState> = {}): SessionState => ({
    refreshTokenHash: 'hash-r1',
    expiresAt: EXPIRES_AT,
    revokedAt: null,
    ...overrides,
  });

  it('REQ-13-5: rotates the latest token just inside 30 days (2026-01-30T23:59:59Z)', () => {
    expect(
      evaluateRefresh(session(), 'hash-r1', new Date('2026-01-30T23:59:59Z')),
    ).toEqual({ kind: 'rotate' });
  });

  it('REQ-13-5: rotates one millisecond before the expiry', () => {
    expect(
      evaluateRefresh(
        session(),
        'hash-r1',
        new Date('2026-01-30T23:59:59.999Z'),
      ),
    ).toEqual({ kind: 'rotate' });
  });

  it('REQ-13-5: rotates a token right after it was issued', () => {
    expect(
      evaluateRefresh(session(), 'hash-r1', new Date('2026-01-01T00:00:00Z')),
    ).toEqual({ kind: 'rotate' });
  });

  it('REQ-13-5: rejects as expired exactly at expiresAt (2026-01-31T00:00:00Z)', () => {
    expect(
      evaluateRefresh(session(), 'hash-r1', new Date('2026-01-31T00:00:00Z')),
    ).toEqual({ kind: 'reject', reason: 'expired' });
  });

  it('REQ-13-5: rejects as expired one millisecond after expiresAt', () => {
    expect(
      evaluateRefresh(
        session(),
        'hash-r1',
        new Date('2026-01-31T00:00:00.001Z'),
      ),
    ).toEqual({ kind: 'reject', reason: 'expired' });
  });

  it('REQ-13-5: rejects an unknown session as not_found', () => {
    expect(
      evaluateRefresh(undefined, 'hash-r1', new Date('2026-01-10T00:00:00Z')),
    ).toEqual({ kind: 'reject', reason: 'not_found' });
  });

  it('REQ-13-6: rejects an ended session as revoked', () => {
    expect(
      evaluateRefresh(
        session({ revokedAt: new Date('2026-01-05T00:00:00Z') }),
        'hash-r1',
        new Date('2026-01-10T00:00:00Z'),
      ),
    ).toEqual({ kind: 'reject', reason: 'revoked' });
  });

  it('REQ-13-6: rejects a session revoked at this very moment as revoked', () => {
    const now = new Date('2026-01-10T00:00:00Z');

    expect(
      evaluateRefresh(session({ revokedAt: now }), 'hash-r1', now),
    ).toEqual({ kind: 'reject', reason: 'revoked' });
  });

  it('REQ-13-5: a rotated (older) token is a reuse', () => {
    expect(
      evaluateRefresh(
        session({ refreshTokenHash: 'hash-r2' }),
        'hash-r1',
        new Date('2026-01-10T00:00:00Z'),
      ),
    ).toEqual({ kind: 'reuse' });
  });

  it('REQ-13-5: a hash that differs only in case is a reuse', () => {
    expect(
      evaluateRefresh(
        session({ refreshTokenHash: 'abcdef' }),
        'ABCDEF',
        new Date('2026-01-10T00:00:00Z'),
      ),
    ).toEqual({ kind: 'reuse' });
  });

  it('REQ-13-5: an empty presented hash is a reuse, not a rotation', () => {
    expect(
      evaluateRefresh(session(), '', new Date('2026-01-10T00:00:00Z')),
    ).toEqual({ kind: 'reuse' });
  });

  it('REQ-13-5: revoked beats expired and reuse', () => {
    expect(
      evaluateRefresh(
        session({
          revokedAt: new Date('2026-01-05T00:00:00Z'),
          refreshTokenHash: 'hash-r2',
        }),
        'hash-r1',
        new Date('2026-02-01T00:00:00Z'),
      ),
    ).toEqual({ kind: 'reject', reason: 'revoked' });
  });

  it('REQ-13-5: revoked beats reuse before the expiry', () => {
    expect(
      evaluateRefresh(
        session({
          revokedAt: new Date('2026-01-05T00:00:00Z'),
          refreshTokenHash: 'hash-r2',
        }),
        'hash-r1',
        new Date('2026-01-10T00:00:00Z'),
      ),
    ).toEqual({ kind: 'reject', reason: 'revoked' });
  });

  it('REQ-13-5: revoked beats expired with the latest hash', () => {
    expect(
      evaluateRefresh(
        session({ revokedAt: new Date('2026-01-05T00:00:00Z') }),
        'hash-r1',
        new Date('2026-01-31T00:00:00Z'),
      ),
    ).toEqual({ kind: 'reject', reason: 'revoked' });
  });

  it('REQ-13-5: expired beats reuse', () => {
    expect(
      evaluateRefresh(
        session({ refreshTokenHash: 'hash-r2' }),
        'hash-r1',
        new Date('2026-01-31T00:00:00Z'),
      ),
    ).toEqual({ kind: 'reject', reason: 'expired' });
  });
});
