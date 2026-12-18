import { HttpException } from '@nestjs/common';
import { parseRefreshToken, type GoogleIdentity } from '@travel/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  FakeGoogleIdTokenVerifier,
  fakeGoogleIdToken,
} from '../../providers/google-identity/fake-google-id-token-verifier';
import type { AuthConfig, AuthPrincipal } from './auth.interface';
import { AuthService } from './auth.service';
import { InMemorySessionRepository } from './repositories/in-memory-session.repository';
import { InMemoryUserRepository } from './repositories/in-memory-user.repository';
import type { OwnedResourceTransfer } from './repositories/owned-resource-transfer.interface';
import { TokenService } from './token.service';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const KEY = new TextEncoder().encode('k'.repeat(32));
const CONFIG: AuthConfig = {
  accessTokenTtlSeconds: 900,
  refreshTokenTtlDays: 30,
  secureCookie: false,
};
const AN: GoogleIdentity = {
  sub: 'g-100',
  email: 'an@example.com',
  emailVerified: true,
  name: 'An Nguyen',
  picture: 'https://lh3.googleusercontent.com/a/an.png',
};
const BA: GoogleIdentity = {
  sub: 'g-300',
  email: 'ba@example.com',
  emailVerified: true,
  name: 'Ba Tran',
  picture: null,
};

const rejection = async (
  run: () => Promise<unknown>,
): Promise<{ status: number; body: unknown }> => {
  const error = await Promise.resolve()
    .then(run)
    .then(
      () => undefined,
      (reason: unknown) => reason,
    );
  if (!(error instanceof HttpException)) {
    throw new Error(`expected an HttpException, got ${String(error)}`, {
      cause: error,
    });
  }
  return { status: error.getStatus(), body: error.getResponse() };
};

const unauthorized = (code: string) => ({
  status: 401,
  body: expect.objectContaining({ statusCode: 401, code }),
});

/** Resolves with 'resolved', or with the status and body of an HttpException. */
const settle = (
  run: () => Promise<unknown>,
): Promise<'resolved' | { status: number; body: unknown }> =>
  Promise.resolve()
    .then(run)
    .then(
      () => 'resolved' as const,
      (reason: unknown) => {
        if (!(reason instanceof HttpException)) {
          throw reason;
        }
        return { status: reason.getStatus(), body: reason.getResponse() };
      },
    );

/**
 * Holds every findById of `repo` until `readers` calls have read the session,
 * so concurrent refreshes all read before any of them stores a new hash.
 */
const holdReadsUntil = (repo: InMemorySessionRepository, readers: number) => {
  const read = repo.findById.bind(repo);
  let started = 0;
  let release: () => void = () => undefined;
  const allRead = new Promise<void>((resolve) => {
    release = resolve;
  });
  return vi.spyOn(repo, 'findById').mockImplementation(async (id) => {
    const session = await read(id);
    started += 1;
    if (started >= readers) {
      release();
    }
    await allRead;
    return session;
  });
};

describe('AuthService', () => {
  let now: Date;
  let sessions: InMemorySessionRepository;
  let users: InMemoryUserRepository;
  let transferCalls: unknown[][];
  /** How many of the next transfer calls reject with "transfer failed". */
  let failTransfers: number;
  let transfer: OwnedResourceTransfer;
  let tokens: TokenService;
  let service: AuthService;

  const principalOf = async (accessToken: string): Promise<AuthPrincipal> => {
    const check = await tokens.verifyAccessToken(accessToken);
    if (!check.ok) {
      throw new Error(`access token rejected: ${check.code}`);
    }
    return check.principal;
  };
  const sessionIdOf = (refreshToken: string): string => {
    const parsed = parseRefreshToken(refreshToken);
    if (parsed === null) {
      throw new Error(`not a refresh token: ${refreshToken}`);
    }
    return parsed.sessionId;
  };

  beforeEach(() => {
    now = new Date('2026-01-01T00:00:00Z');
    const clock = () => now;
    let call = 0;
    const randomBytes = (size: number): Uint8Array => {
      call += 1;
      return new Uint8Array(size).fill(call);
    };
    sessions = new InMemorySessionRepository();
    users = new InMemoryUserRepository(
      (id) => sessions.deleteAllForUser(id),
      (id, at) => void sessions.revokeAllForUser(id, at),
    );
    transferCalls = [];
    failTransfers = 0;
    transfer = {
      name: 'trips',
      transfer: (from, to, tx) => {
        transferCalls.push([from, to, tx]);
        if (failTransfers > 0) {
          failTransfers -= 1;
          return Promise.reject(new Error('transfer failed'));
        }
        return Promise.resolve();
      },
    };
    tokens = new TokenService(KEY, CONFIG, clock, randomBytes);
    service = new AuthService(
      users,
      sessions,
      [transfer],
      new FakeGoogleIdTokenVerifier(),
      CONFIG,
      clock,
      tokens,
    );
  });

  describe('REQ-13-1 guest session without sign-up', () => {
    it('REQ-13-1: a guest at 2026-01-01T00:00:00Z gets 900 s and 2026-01-31T00:00:00.000Z', async () => {
      const pair = await service.startGuest();

      expect(pair).toEqual({
        accessToken: expect.any(String),
        accessTokenExpiresIn: 900,
        refreshToken: expect.any(String),
        refreshTokenExpiresAt: new Date('2026-01-31T00:00:00.000Z'),
        user: {
          id: expect.stringMatching(UUID),
          role: 'guest',
          email: null,
          displayName: null,
          avatarUrl: null,
        },
      });
      expect(users.users.get(pair.user.id)?.role).toBe('guest');
    });

    it('REQ-13-1: stores only the sha256 of the refresh secret, expiring in 30 days', async () => {
      const pair = await service.startGuest();
      const parsed = parseRefreshToken(pair.refreshToken);

      expect(parsed).not.toBeNull();
      await expect(
        sessions.findById(parsed?.sessionId ?? ''),
      ).resolves.toMatchObject({
        userId: pair.user.id,
        refreshTokenHash: tokens.hashRefreshSecret(parsed?.secret ?? ''),
        expiresAt: new Date('2026-01-31T00:00:00Z'),
        revokedAt: null,
      });
    });

    it('REQ-13-1: the access token names the guest and its session', async () => {
      const pair = await service.startGuest();

      await expect(principalOf(pair.accessToken)).resolves.toEqual({
        userId: pair.user.id,
        role: 'guest',
        sessionId: sessionIdOf(pair.refreshToken),
      });
    });

    it('REQ-13-1: two guests are two users', async () => {
      const first = await service.startGuest();
      const second = await service.startGuest();

      expect(first.user.id).not.toBe(second.user.id);
      expect(first.refreshToken).not.toBe(second.refreshToken);
      expect(users.users.size).toBe(2);
    });
  });

  describe('REQ-13-2 Google sign-in creates or reuses a user', () => {
    it('REQ-13-2: the first sign-in for g-100 creates a user', async () => {
      const pair = await service.signInWithGoogle(fakeGoogleIdToken(AN), null);

      expect(pair).toEqual({
        accessToken: expect.any(String),
        accessTokenExpiresIn: 900,
        refreshToken: expect.any(String),
        refreshTokenExpiresAt: new Date('2026-01-31T00:00:00.000Z'),
        user: {
          id: expect.stringMatching(UUID),
          role: 'user',
          email: 'an@example.com',
          displayName: 'An Nguyen',
          avatarUrl: 'https://lh3.googleusercontent.com/a/an.png',
        },
      });
      await expect(principalOf(pair.accessToken)).resolves.toEqual({
        userId: pair.user.id,
        role: 'user',
        sessionId: sessionIdOf(pair.refreshToken),
      });
    });

    it('REQ-13-2: a later sign-in reuses U1 and updates the name to "An N."', async () => {
      const first = await service.signInWithGoogle(fakeGoogleIdToken(AN), null);
      now = new Date('2026-01-05T00:00:00Z');

      const later = await service.signInWithGoogle(
        fakeGoogleIdToken({ ...AN, name: 'An N.' }),
        null,
      );

      expect(later.user).toEqual({ ...first.user, displayName: 'An N.' });
      const linked = [...users.users.values()].filter(
        (user) => user.googleSub === 'g-100',
      );
      expect(linked).toHaveLength(1);
      expect(users.users.size).toBe(1);
    });

    it('REQ-13-2: an unverified email is rejected with GOOGLE_EMAIL_NOT_VERIFIED and creates no user', async () => {
      expect(
        await rejection(() =>
          service.signInWithGoogle(
            fakeGoogleIdToken({ ...AN, emailVerified: false }),
            null,
          ),
        ),
      ).toEqual(unauthorized('GOOGLE_EMAIL_NOT_VERIFIED'));
      expect(users.users.size).toBe(0);
      expect(sessions.sessions.size).toBe(0);
    });

    it('REQ-13-2: an invalid ID token is rejected with GOOGLE_TOKEN_INVALID and creates no user', async () => {
      expect(
        await rejection(() => service.signInWithGoogle('garbage', null)),
      ).toEqual(unauthorized('GOOGLE_TOKEN_INVALID'));
      expect(users.users.size).toBe(0);
      expect(sessions.sessions.size).toBe(0);
    });

    it('REQ-13-2: an unverified email from a guest leaves the guest as it was', async () => {
      const guest = await service.startGuest();
      const caller = await principalOf(guest.accessToken);

      expect(
        await rejection(() =>
          service.signInWithGoogle(
            fakeGoogleIdToken({ ...AN, emailVerified: false }),
            caller,
          ),
        ),
      ).toEqual(unauthorized('GOOGLE_EMAIL_NOT_VERIFIED'));
      expect(users.users.get(guest.user.id)?.role).toBe('guest');
      expect(transferCalls).toEqual([]);
      await expect(service.refresh(guest.refreshToken)).resolves.toMatchObject({
        user: { id: guest.user.id },
      });
    });
  });

  describe('REQ-13-3 guest data moves to the signed-in account', () => {
    it('REQ-13-3: guest G1 signing in to new account g-200 keeps its id and becomes a user', async () => {
      const g1 = await service.startGuest();
      const caller = await principalOf(g1.accessToken);
      now = new Date('2026-01-02T00:00:00Z');

      const pair = await service.signInWithGoogle(
        fakeGoogleIdToken({ ...AN, sub: 'g-200' }),
        caller,
      );

      expect(pair.user).toEqual({
        id: g1.user.id,
        role: 'user',
        email: 'an@example.com',
        displayName: 'An Nguyen',
        avatarUrl: 'https://lh3.googleusercontent.com/a/an.png',
      });
      expect(users.users.size).toBe(1);
      expect(users.users.get(g1.user.id)?.googleSub).toBe('g-200');
      expect(transferCalls).toEqual([]);
      expect(pair.refreshTokenExpiresAt).toEqual(
        new Date('2026-02-01T00:00:00Z'),
      );
    });

    it('REQ-13-3: the upgraded guest session R1 is ended, the new one works', async () => {
      const g1 = await service.startGuest();
      const caller = await principalOf(g1.accessToken);
      now = new Date('2026-01-02T00:00:00Z');

      const pair = await service.signInWithGoogle(
        fakeGoogleIdToken({ ...AN, sub: 'g-200' }),
        caller,
      );

      expect(await rejection(() => service.refresh(g1.refreshToken))).toEqual(
        unauthorized('REFRESH_TOKEN_INVALID'),
      );
      await expect(
        sessions.findById(sessionIdOf(g1.refreshToken)),
      ).resolves.toMatchObject({ revokedAt: new Date('2026-01-02T00:00:00Z') });
      expect(sessionIdOf(pair.refreshToken)).not.toBe(
        sessionIdOf(g1.refreshToken),
      );
      await expect(principalOf(pair.accessToken)).resolves.toEqual({
        userId: g1.user.id,
        role: 'user',
        sessionId: sessionIdOf(pair.refreshToken),
      });
      await expect(service.refresh(pair.refreshToken)).resolves.toMatchObject({
        user: { id: g1.user.id, role: 'user' },
      });
    });

    it('REQ-13-3: guest G2 signing in to g-100 (user U1) moves its data to U1 and is deleted', async () => {
      const u1 = await service.signInWithGoogle(fakeGoogleIdToken(AN), null);
      const g2 = await service.startGuest();
      const caller = await principalOf(g2.accessToken);

      const pair = await service.signInWithGoogle(
        fakeGoogleIdToken(AN),
        caller,
      );

      expect(pair.user).toEqual(u1.user);
      expect(transferCalls).toEqual([[g2.user.id, u1.user.id, null]]);
      await expect(users.findById(g2.user.id)).resolves.toBeNull();
      expect(users.users.size).toBe(1);
    });

    it('REQ-13-3: after the transfer, G2 refresh and profile are rejected', async () => {
      await service.signInWithGoogle(fakeGoogleIdToken(AN), null);
      const g2 = await service.startGuest();
      const caller = await principalOf(g2.accessToken);

      await service.signInWithGoogle(fakeGoogleIdToken(AN), caller);

      expect(await rejection(() => service.refresh(g2.refreshToken))).toEqual(
        unauthorized('REFRESH_TOKEN_INVALID'),
      );
      expect(await rejection(() => service.getProfile(caller))).toEqual(
        unauthorized('AUTH_TOKEN_INVALID'),
      );
    });

    it('REQ-13-3: a signed-in user U1 signing in to g-300 (U3) gets U3 and merges nothing', async () => {
      const u1 = await service.signInWithGoogle(fakeGoogleIdToken(AN), null);
      const u3 = await service.signInWithGoogle(fakeGoogleIdToken(BA), null);
      const u1Before = users.users.get(u1.user.id);
      const caller = await principalOf(u1.accessToken);

      const pair = await service.signInWithGoogle(
        fakeGoogleIdToken(BA),
        caller,
      );

      expect(pair.user).toEqual(u3.user);
      expect(transferCalls).toEqual([]);
      expect(users.users.get(u1.user.id)).toEqual(u1Before);
      expect(users.users.size).toBe(2);
      await expect(service.refresh(u1.refreshToken)).resolves.toMatchObject({
        user: { id: u1.user.id },
      });
    });
    it('REQ-13-3: the upgrade of G1 is one upgradeGuest call with g-200 and the sign-in time', async () => {
      const g1 = await service.startGuest();
      const caller = await principalOf(g1.accessToken);
      now = new Date('2026-01-02T00:00:00Z');
      const upgradeGuest = vi.spyOn(users, 'upgradeGuest');
      const linkGoogleProfile = vi.spyOn(users, 'linkGoogleProfile');

      const pair = await service.signInWithGoogle(
        fakeGoogleIdToken({ ...AN, sub: 'g-200' }),
        caller,
      );

      expect(upgradeGuest).toHaveBeenCalledTimes(1);
      expect(upgradeGuest).toHaveBeenCalledWith(
        g1.user.id,
        { ...AN, sub: 'g-200' },
        new Date('2026-01-02T00:00:00Z'),
      );
      expect(linkGoogleProfile).not.toHaveBeenCalled();
      expect(pair.user).toEqual({
        id: g1.user.id,
        role: 'user',
        email: 'an@example.com',
        displayName: 'An Nguyen',
        avatarUrl: 'https://lh3.googleusercontent.com/a/an.png',
      });
    });

    it('REQ-13-3: the transfer of G2 to U1 is one mergeGuestInto call with the transfers, g-100 and the sign-in time', async () => {
      const u1 = await service.signInWithGoogle(fakeGoogleIdToken(AN), null);
      const g2 = await service.startGuest();
      const caller = await principalOf(g2.accessToken);
      now = new Date('2026-01-03T00:00:00Z');
      const mergeGuestInto = vi.spyOn(users, 'mergeGuestInto');
      const linkGoogleProfile = vi.spyOn(users, 'linkGoogleProfile');
      const revokeAllForUser = vi.spyOn(sessions, 'revokeAllForUser');

      const pair = await service.signInWithGoogle(
        fakeGoogleIdToken({ ...AN, name: 'An N.' }),
        caller,
      );

      expect(mergeGuestInto).toHaveBeenCalledTimes(1);
      expect(mergeGuestInto).toHaveBeenCalledWith(
        g2.user.id,
        u1.user.id,
        [transfer],
        { ...AN, name: 'An N.' },
        new Date('2026-01-03T00:00:00Z'),
      );
      expect(linkGoogleProfile).not.toHaveBeenCalled();
      expect(revokeAllForUser).not.toHaveBeenCalled();
      expect(pair.user).toEqual({ ...u1.user, displayName: 'An N.' });
      expect(users.users.get(u1.user.id)?.updatedAt).toEqual(
        new Date('2026-01-03T00:00:00Z'),
      );
    });

    it('REQ-13-3: when the upgrade is rejected (g-200 linked meanwhile to U2), no session opens and G1 stays a signed-in guest', async () => {
      const g1 = await service.startGuest();
      const caller = await principalOf(g1.accessToken);
      const u2 = await service.signInWithGoogle(
        fakeGoogleIdToken({ ...AN, sub: 'g-200' }),
        null,
      );
      const g1Before = users.users.get(g1.user.id);
      // The lookup ran before U2 was linked, so the plan is still an upgrade.
      vi.spyOn(users, 'findByGoogleSub').mockResolvedValueOnce(null);

      const outcome = await Promise.resolve()
        .then(() =>
          service.signInWithGoogle(
            fakeGoogleIdToken({ ...AN, sub: 'g-200' }),
            caller,
          ),
        )
        .then(
          () => 'resolved',
          () => 'rejected',
        );

      expect(outcome).toBe('rejected');
      expect(sessions.sessions.size).toBe(2);
      expect(users.users.get(g1.user.id)).toEqual(g1Before);
      expect(users.users.get(u2.user.id)?.googleSub).toBe('g-200');
      await expect(
        sessions.findById(sessionIdOf(g1.refreshToken)),
      ).resolves.toMatchObject({ revokedAt: null });
      // G1 is not signed out: its session works and it can sign in to g-400.
      const refreshed = await service.refresh(g1.refreshToken);
      expect(refreshed.user).toEqual({ ...g1.user, role: 'guest' });
      await expect(
        service.signInWithGoogle(
          fakeGoogleIdToken({ ...AN, sub: 'g-400' }),
          caller,
        ),
      ).resolves.toMatchObject({ user: { id: g1.user.id, role: 'user' } });
    });

    it('REQ-13-3: guests G1 and G2 signing in to new account g-200 at once: one is upgraded, the other stays a signed-in guest', async () => {
      const g1 = await service.startGuest();
      const g2 = await service.startGuest();
      const guestsBefore = new Map(
        [g1, g2].map((pair) => [pair.user.id, users.users.get(pair.user.id)]),
      );
      const callers = [
        await principalOf(g1.accessToken),
        await principalOf(g2.accessToken),
      ];
      now = new Date('2026-01-02T00:00:00Z');
      // Both look up g-200 before either links it.
      const lookUp = users.findByGoogleSub.bind(users);
      let lookups = 0;
      let release: () => void = () => undefined;
      const bothLookedUp = new Promise<void>((resolve) => {
        release = resolve;
      });
      vi.spyOn(users, 'findByGoogleSub').mockImplementation(async (sub) => {
        const found = await lookUp(sub);
        lookups += 1;
        if (lookups >= 2) {
          release();
        }
        await bothLookedUp;
        return found;
      });

      const results = await Promise.allSettled(
        callers.map((caller) =>
          service.signInWithGoogle(
            fakeGoogleIdToken({ ...AN, sub: 'g-200' }),
            caller,
          ),
        ),
      );

      expect(results.map((result) => result.status).sort()).toEqual([
        'fulfilled',
        'rejected',
      ]);
      const winner = results.find((result) => result.status === 'fulfilled');
      if (winner?.status !== 'fulfilled') {
        throw new Error('expected one fulfilled sign-in');
      }
      const upgraded = winner.value.user.id;
      const loser = upgraded === g1.user.id ? g2 : g1;
      expect([g1.user.id, g2.user.id]).toContain(upgraded);
      expect(winner.value.user).toMatchObject({ id: upgraded, role: 'user' });
      expect(users.users.get(upgraded)?.googleSub).toBe('g-200');
      expect(users.users.get(loser.user.id)).toEqual(
        guestsBefore.get(loser.user.id),
      );
      // Two guest sessions plus the winner's new one; the loser got none.
      expect(sessions.sessions.size).toBe(3);
      await expect(
        sessions.findById(sessionIdOf(loser.refreshToken)),
      ).resolves.toMatchObject({ revokedAt: null });
      await expect(service.refresh(loser.refreshToken)).resolves.toMatchObject({
        user: { id: loser.user.id, role: 'guest' },
      });
    });

    it('REQ-13-3: when a transfer fails, G2 keeps its session and can sign in to g-100 again', async () => {
      const u1 = await service.signInWithGoogle(fakeGoogleIdToken(AN), null);
      const g2 = await service.startGuest();
      const caller = await principalOf(g2.accessToken);
      const u1Before = users.users.get(u1.user.id);
      failTransfers = 1;
      now = new Date('2026-01-02T00:00:00Z');

      await expect(
        service.signInWithGoogle(
          fakeGoogleIdToken({ ...AN, name: 'An N.' }),
          caller,
        ),
      ).rejects.toThrow('transfer failed');

      expect(sessions.sessions.size).toBe(2);
      expect(users.users.get(u1.user.id)).toEqual(u1Before);
      expect(users.users.get(g2.user.id)?.role).toBe('guest');
      await expect(service.refresh(g2.refreshToken)).resolves.toMatchObject({
        user: { id: g2.user.id, role: 'guest' },
      });

      const retry = await service.signInWithGoogle(
        fakeGoogleIdToken(AN),
        caller,
      );

      expect(retry.user).toEqual(u1.user);
      expect(transferCalls).toEqual([
        [g2.user.id, u1.user.id, null],
        [g2.user.id, u1.user.id, null],
      ]);
      await expect(users.findById(g2.user.id)).resolves.toBeNull();
    });
  });

  describe('REQ-13-4 current user profile', () => {
    it('REQ-13-4: U1 gets its profile', async () => {
      const u1 = await service.signInWithGoogle(fakeGoogleIdToken(AN), null);

      await expect(
        service.getProfile(await principalOf(u1.accessToken)),
      ).resolves.toEqual({
        id: u1.user.id,
        role: 'user',
        email: 'an@example.com',
        displayName: 'An Nguyen',
        avatarUrl: 'https://lh3.googleusercontent.com/a/an.png',
      });
    });

    it('REQ-13-4: a guest gets its profile', async () => {
      const guest = await service.startGuest();

      await expect(
        service.getProfile(await principalOf(guest.accessToken)),
      ).resolves.toEqual(guest.user);
    });

    it('REQ-13-4: a principal of a user that does not exist is AUTH_TOKEN_INVALID', async () => {
      expect(
        await rejection(() =>
          service.getProfile({
            userId: '0b0e5d0a-4f6e-4c1e-9a7b-2f3c4d5e6f70',
            role: 'guest',
            sessionId: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
          }),
        ),
      ).toEqual(unauthorized('AUTH_TOKEN_INVALID'));
    });
  });

  describe('REQ-13-5 refresh token rotation', () => {
    it('REQ-13-5: R1 refreshed at 2026-01-10 gives R2 expiring 2026-02-09T00:00:00.000Z', async () => {
      const first = await service.startGuest();
      now = new Date('2026-01-10T00:00:00Z');

      const second = await service.refresh(first.refreshToken);

      expect(second).toEqual({
        accessToken: expect.any(String),
        accessTokenExpiresIn: 900,
        refreshToken: expect.any(String),
        refreshTokenExpiresAt: new Date('2026-02-09T00:00:00.000Z'),
        user: first.user,
      });
      expect(second.refreshToken).not.toBe(first.refreshToken);
      expect(second.accessToken).not.toBe(first.accessToken);
      expect(sessionIdOf(second.refreshToken)).toBe(
        sessionIdOf(first.refreshToken),
      );
      await expect(
        sessions.findById(sessionIdOf(first.refreshToken)),
      ).resolves.toMatchObject({
        expiresAt: new Date('2026-02-09T00:00:00Z'),
        revokedAt: null,
      });
    });

    it('REQ-13-5: reusing rotated R1 ends the session, so R2 fails too', async () => {
      const first = await service.startGuest();
      now = new Date('2026-01-10T00:00:00Z');
      const second = await service.refresh(first.refreshToken);

      expect(
        await rejection(() => service.refresh(first.refreshToken)),
      ).toEqual(unauthorized('REFRESH_TOKEN_INVALID'));
      expect(
        await rejection(() => service.refresh(second.refreshToken)),
      ).toEqual(unauthorized('REFRESH_TOKEN_INVALID'));
      await expect(
        sessions.findById(sessionIdOf(first.refreshToken)),
      ).resolves.toMatchObject({ revokedAt: now });
    });

    it('REQ-13-5: a token issued 2026-01-01 still works at 2026-01-30T23:59:59Z', async () => {
      const first = await service.startGuest();
      now = new Date('2026-01-30T23:59:59Z');

      await expect(service.refresh(first.refreshToken)).resolves.toMatchObject({
        refreshTokenExpiresAt: new Date('2026-03-01T23:59:59.000Z'),
      });
    });

    it('REQ-13-5: a token issued 2026-01-01 fails at 2026-01-31T00:00:00Z', async () => {
      const first = await service.startGuest();
      now = new Date('2026-01-31T00:00:00Z');

      expect(
        await rejection(() => service.refresh(first.refreshToken)),
      ).toEqual(unauthorized('REFRESH_TOKEN_INVALID'));
    });

    it.each([
      ['not-a-token', 'not-a-token'],
      ['no token', undefined],
      [
        'a well-formed token of an unknown session',
        'a0000000-0000-4000-8000-0000000000ff.AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8',
      ],
    ])('REQ-13-5: %s is REFRESH_TOKEN_INVALID', async (_label, token) => {
      await service.startGuest();

      expect(await rejection(() => service.refresh(token))).toEqual(
        unauthorized('REFRESH_TOKEN_INVALID'),
      );
    });

    it('REQ-13-5: a wrong secret for a known session is a reuse and ends that session', async () => {
      const first = await service.startGuest();
      const forged = `${sessionIdOf(first.refreshToken)}.${'A'.repeat(42)}E`;

      expect(await rejection(() => service.refresh(forged))).toEqual(
        unauthorized('REFRESH_TOKEN_INVALID'),
      );
      expect(
        await rejection(() => service.refresh(first.refreshToken)),
      ).toEqual(unauthorized('REFRESH_TOKEN_INVALID'));
    });

    it('REQ-13-5: two refreshes with R1 at once: one gets a new pair, the other REFRESH_TOKEN_INVALID, and the session ends', async () => {
      const first = await service.startGuest();
      const sessionId = sessionIdOf(first.refreshToken);
      now = new Date('2026-01-10T00:00:00Z');
      const reads = holdReadsUntil(sessions, 2);

      const results = await Promise.allSettled([
        service.refresh(first.refreshToken),
        service.refresh(first.refreshToken),
      ]);
      reads.mockRestore();

      expect(results.map((result) => result.status).sort()).toEqual([
        'fulfilled',
        'rejected',
      ]);
      const winner = results.find((result) => result.status === 'fulfilled');
      const loser = results.find((result) => result.status === 'rejected');
      if (winner?.status !== 'fulfilled' || loser?.status !== 'rejected') {
        throw new Error('expected one fulfilled and one rejected refresh');
      }
      expect(winner.value).toMatchObject({
        refreshTokenExpiresAt: new Date('2026-02-09T00:00:00.000Z'),
        user: first.user,
      });
      expect(await settle(() => Promise.reject(loser.reason))).toEqual(
        unauthorized('REFRESH_TOKEN_INVALID'),
      );
      await expect(sessions.findById(sessionId)).resolves.toMatchObject({
        revokedAt: new Date('2026-01-10T00:00:00Z'),
      });
      expect(
        await settle(() => service.refresh(winner.value.refreshToken)),
      ).toEqual(unauthorized('REFRESH_TOKEN_INVALID'));
    });

    it('REQ-13-5: when rotate answers false, refresh is REFRESH_TOKEN_INVALID and the session ends', async () => {
      const first = await service.startGuest();
      const sessionId = sessionIdOf(first.refreshToken);
      now = new Date('2026-01-10T00:00:00Z');
      const rotate = vi.spyOn(sessions, 'rotate').mockResolvedValue(false);

      expect(await settle(() => service.refresh(first.refreshToken))).toEqual(
        unauthorized('REFRESH_TOKEN_INVALID'),
      );

      expect(rotate).toHaveBeenCalledTimes(1);
      await expect(sessions.findById(sessionId)).resolves.toMatchObject({
        revokedAt: new Date('2026-01-10T00:00:00Z'),
      });
    });

    it('REQ-13-5: refresh passes the stored hash of R1 as the expected hash', async () => {
      const first = await service.startGuest();
      const sessionId = sessionIdOf(first.refreshToken);
      const stored = await sessions.findById(sessionId);
      now = new Date('2026-01-10T00:00:00Z');
      const rotate = vi.spyOn(sessions, 'rotate');

      await service.refresh(first.refreshToken);

      expect(rotate).toHaveBeenCalledTimes(1);
      expect(rotate).toHaveBeenCalledWith(
        sessionId,
        expect.any(String),
        new Date('2026-02-09T00:00:00Z'),
        new Date('2026-01-10T00:00:00Z'),
        stored?.refreshTokenHash,
      );
      expect(rotate.mock.calls[0]?.[1]).not.toBe(stored?.refreshTokenHash);
    });
  });

  describe('REQ-13-6 sign-out ends the session', () => {
    it('REQ-13-6: refresh with R1 fails after logout with R1', async () => {
      const first = await service.startGuest();

      await expect(service.logout(first.refreshToken)).resolves.toBeUndefined();

      expect(
        await rejection(() => service.refresh(first.refreshToken)),
      ).toEqual(unauthorized('REFRESH_TOKEN_INVALID'));
      await expect(
        sessions.findById(sessionIdOf(first.refreshToken)),
      ).resolves.toMatchObject({ revokedAt: now });
    });

    it.each([
      ['not-a-token', 'not-a-token'],
      ['no token', undefined],
      [
        'a well-formed token of an unknown session',
        'a0000000-0000-4000-8000-0000000000ff.AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8',
      ],
    ])('REQ-13-6: logout with %s succeeds', async (_label, token) => {
      await expect(service.logout(token)).resolves.toBeUndefined();
    });

    it('REQ-13-6: signing out twice succeeds', async () => {
      const first = await service.startGuest();

      await service.logout(first.refreshToken);

      await expect(service.logout(first.refreshToken)).resolves.toBeUndefined();
    });

    it('REQ-13-6: U1 signing out with R1 keeps device S1 signed in', async () => {
      const r1 = await service.signInWithGoogle(fakeGoogleIdToken(AN), null);
      const s1 = await service.signInWithGoogle(fakeGoogleIdToken(AN), null);

      await service.logout(r1.refreshToken);

      await expect(service.refresh(s1.refreshToken)).resolves.toMatchObject({
        user: { id: r1.user.id },
      });
    });
  });
});
