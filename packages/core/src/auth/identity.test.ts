import { describe, expect, it } from 'vitest';
import type { GoogleIdentity, Principal } from './auth.types';
import {
  checkGoogleIdentity,
  checkOwnership,
  planGuestMerge,
} from './identity';

const AN: GoogleIdentity = {
  sub: 'g-100',
  email: 'an@example.com',
  emailVerified: true,
  name: 'An Nguyen',
  picture: 'https://lh3.googleusercontent.com/a/an.png',
};

const guest = (userId: string): Principal => ({ userId, role: 'guest' });
const user = (userId: string): Principal => ({ userId, role: 'user' });
const admin = (userId: string): Principal => ({ userId, role: 'admin' });

describe('PBI-2 Google identity check', () => {
  it('PBI-2: accepts a verified email', () => {
    expect(checkGoogleIdentity(AN)).toEqual({ ok: true });
  });

  it('PBI-2: accepts a verified email without name or picture', () => {
    expect(checkGoogleIdentity({ ...AN, name: null, picture: null })).toEqual({
      ok: true,
    });
  });

  it('PBI-2: rejects email_verified false with GOOGLE_EMAIL_NOT_VERIFIED', () => {
    expect(checkGoogleIdentity({ ...AN, emailVerified: false })).toEqual({
      ok: false,
      code: 'GOOGLE_EMAIL_NOT_VERIFIED',
    });
  });
});

describe('PBI-3 guest merge plan', () => {
  it('PBI-3: a guest G1 signing in to an unlinked Google account is upgraded in place', () => {
    expect(planGuestMerge(guest('G1'), null)).toEqual({
      kind: 'upgrade',
      guestId: 'G1',
    });
  });

  it('PBI-3: a guest G2 signing in to the account of U1 transfers to U1', () => {
    expect(planGuestMerge(guest('G2'), 'U1')).toEqual({
      kind: 'transfer',
      guestId: 'G2',
      userId: 'U1',
    });
  });

  it('PBI-3: a signed-in user U1 signing in to the account of U3 merges nothing', () => {
    expect(planGuestMerge(user('U1'), 'U3')).toEqual({ kind: 'none' });
  });

  it('PBI-3: a signed-in user signing in to an unlinked account merges nothing', () => {
    expect(planGuestMerge(user('U1'), null)).toEqual({ kind: 'none' });
  });

  it('PBI-3: an admin caller merges nothing', () => {
    expect(planGuestMerge(admin('A1'), 'U3')).toEqual({ kind: 'none' });
    expect(planGuestMerge(admin('A1'), null)).toEqual({ kind: 'none' });
  });

  it('PBI-2: no caller token merges nothing, linked or not', () => {
    expect(planGuestMerge(null, 'U1')).toEqual({ kind: 'none' });
    expect(planGuestMerge(null, null)).toEqual({ kind: 'none' });
  });
});

describe('PBI-7 owner-only access', () => {
  it('PBI-7: guest G1 passes the check for a resource it owns', () => {
    expect(checkOwnership('G1', guest('G1'))).toEqual({ ok: true });
  });

  it('PBI-7: user U1 passes the check for a resource it owns', () => {
    expect(checkOwnership('U1', user('U1'))).toEqual({ ok: true });
  });

  it('PBI-7: guest G1 gets RESOURCE_NOT_FOUND for a resource of guest G2', () => {
    expect(checkOwnership('G2', guest('G1'))).toEqual({
      ok: false,
      code: 'RESOURCE_NOT_FOUND',
    });
  });

  it('PBI-7: user U1 gets RESOURCE_NOT_FOUND for a resource of user U3', () => {
    expect(checkOwnership('U3', user('U1'))).toEqual({
      ok: false,
      code: 'RESOURCE_NOT_FOUND',
    });
  });

  it('PBI-7: a missing resource gives the same answer as a foreign one', () => {
    expect(checkOwnership(undefined, user('U1'))).toEqual({
      ok: false,
      code: 'RESOURCE_NOT_FOUND',
    });
    expect(checkOwnership(undefined, user('U1'))).toEqual(
      checkOwnership('U3', user('U1')),
    );
  });

  it('PBI-7: an owner id that only differs in case is another owner', () => {
    expect(checkOwnership('g1', guest('G1'))).toEqual({
      ok: false,
      code: 'RESOURCE_NOT_FOUND',
    });
  });
});
