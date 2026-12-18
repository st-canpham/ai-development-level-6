import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import type { GoogleIdentity } from '@travel/core';
import {
  sessions,
  userRole,
  users,
  type Database,
  type DbExecutor,
} from '@travel/db';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DrizzleSessionRepository } from './drizzle-session.repository';
import { DrizzleUserRepository } from './drizzle-user.repository';
import type { OwnedResourceTransfer } from './owned-resource-transfer.interface';

// PGlite has no PostGIS, so only the auth migration is applied (0000 enables PostGIS).
const MIGRATION = join(
  dirname(createRequire(__filename).resolve('@travel/db/package.json')),
  'migrations',
  '0001_auth_users_sessions.sql',
);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const UNKNOWN_ID = 'a0000000-0000-4000-8000-0000000000ff';
const T0 = new Date('2026-01-01T00:00:00Z');
const T1 = new Date('2026-01-10T00:00:00Z');
const T2 = new Date('2026-01-12T00:00:00Z');
const EXP0 = new Date('2026-01-31T00:00:00Z');
const EXP1 = new Date('2026-02-09T00:00:00Z');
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

// Errors can carry their inputs as `cause` (the stubs do, with the db); vitest
// would then try to print the PGlite WASM heap and hang. Rethrow them with the
// message only.
const withPlainErrors = <T extends object>(target: T): T =>
  new Proxy(target, {
    get(object, property, receiver) {
      const value: unknown = Reflect.get(object, property, receiver);
      if (typeof value !== 'function') {
        return value;
      }
      return async (...args: unknown[]): Promise<unknown> => {
        try {
          return await value.apply(object, args);
        } catch (error) {
          throw error instanceof Error ? new Error(error.message) : error;
        }
      };
    },
  });

let client: PGlite;
let db: Database;
let userRepo: DrizzleUserRepository;
let sessionRepo: DrizzleSessionRepository;

beforeAll(async () => {
  client = new PGlite();
  const statements = readFileSync(MIGRATION, 'utf8')
    .split('--> statement-breakpoint')
    .map((statement) => statement.trim())
    .filter((statement) => statement.length > 0);
  for (const statement of statements) {
    await client.exec(statement);
  }
  db = drizzle(client, {
    schema: { users, sessions, userRole },
  }) as unknown as Database;
});

afterAll(async () => {
  await client.close();
});

beforeEach(async () => {
  await client.exec('TRUNCATE users CASCADE');
  userRepo = withPlainErrors(new DrizzleUserRepository(db));
  sessionRepo = withPlainErrors(new DrizzleSessionRepository(db));
});

const newSession = (userId: string, hash = 'hash-r1') =>
  sessionRepo.create({
    userId,
    refreshTokenHash: hash,
    expiresAt: EXP0,
    now: T0,
  });

describe('REQ-13-1 REQ-13-2 REQ-13-3 DrizzleUserRepository on PGlite', () => {
  it('REQ-13-1: createGuest stores a guest with a UUID and no profile', async () => {
    const guest = await userRepo.createGuest(T0);

    expect(guest.id).toMatch(UUID);
    expect(guest).toEqual({
      id: guest.id,
      role: 'guest',
      googleSub: null,
      email: null,
      displayName: null,
      avatarUrl: null,
      createdAt: T0,
      updatedAt: T0,
    });
    await expect(userRepo.findById(guest.id)).resolves.toEqual(guest);
  });

  it('REQ-13-1: two guests are two rows', async () => {
    const first = await userRepo.createGuest(T0);
    const second = await userRepo.createGuest(T0);

    expect(first.id).not.toBe(second.id);
    expect(await db.select().from(users)).toHaveLength(2);
  });

  it('REQ-13-4: findById of an unknown id is null', async () => {
    await userRepo.createGuest(T0);

    await expect(userRepo.findById(UNKNOWN_ID)).resolves.toBeNull();
  });

  it('REQ-13-2: createFromGoogle stores a user linked to g-100', async () => {
    const user = await userRepo.createFromGoogle(AN, T0);

    expect(user.id).toMatch(UUID);
    expect(user).toEqual({
      id: user.id,
      role: 'user',
      googleSub: 'g-100',
      email: 'an@example.com',
      displayName: 'An Nguyen',
      avatarUrl: 'https://lh3.googleusercontent.com/a/an.png',
      createdAt: T0,
      updatedAt: T0,
    });
    await expect(userRepo.findByGoogleSub('g-100')).resolves.toEqual(user);
  });

  it('REQ-13-2: findByGoogleSub of an unlinked account is null', async () => {
    await userRepo.createFromGoogle(AN, T0);
    await userRepo.createGuest(T0);

    await expect(userRepo.findByGoogleSub('g-200')).resolves.toBeNull();
  });

  it('REQ-13-2: linkGoogleProfile refreshes a returning user, one row per account', async () => {
    const user = await userRepo.createFromGoogle(AN, T0);

    const updated = await userRepo.linkGoogleProfile(
      user.id,
      { ...AN, name: 'An N.', picture: null },
      T1,
    );

    expect(updated).toEqual({
      ...user,
      displayName: 'An N.',
      avatarUrl: null,
      updatedAt: T1,
    });
    await expect(userRepo.findById(user.id)).resolves.toEqual(updated);
    expect(
      await db.select().from(users).where(eq(users.googleSub, 'g-100')),
    ).toHaveLength(1);
  });

  it('REQ-13-3: linkGoogleProfile upgrades a guest in place, keeping its id', async () => {
    const guest = await userRepo.createGuest(T0);

    const upgraded = await userRepo.linkGoogleProfile(
      guest.id,
      { ...AN, sub: 'g-200' },
      T1,
    );

    expect(upgraded).toEqual({
      id: guest.id,
      role: 'user',
      googleSub: 'g-200',
      email: 'an@example.com',
      displayName: 'An Nguyen',
      avatarUrl: 'https://lh3.googleusercontent.com/a/an.png',
      createdAt: T0,
      updatedAt: T1,
    });
    await expect(userRepo.findByGoogleSub('g-200')).resolves.toEqual(upgraded);
  });

  it('REQ-13-2: linkGoogleProfile keeps the admin role', async () => {
    const [admin] = await db
      .insert(users)
      .values({ role: 'admin', googleSub: 'g-900', createdAt: T0 })
      .returning();
    if (admin === undefined) {
      throw new Error('admin row not inserted');
    }

    const updated = await userRepo.linkGoogleProfile(
      admin.id,
      { ...AN, sub: 'g-900', email: 'admin@example.com', name: 'Admin' },
      T1,
    );

    expect(updated.role).toBe('admin');
    expect(updated.email).toBe('admin@example.com');
  });

  it('REQ-13-3: upgradeGuest links g-200 to the guest and revokes only its active sessions', async () => {
    const guest = await userRepo.createGuest(T0);
    const other = await userRepo.createFromGoogle(AN, T0);
    const r1 = await newSession(guest.id, 'hash-g1');
    const s1 = await newSession(guest.id, 'hash-g2');
    const ended = await newSession(guest.id, 'hash-ge');
    await sessionRepo.revoke(ended.id, T1);
    const otherSession = await newSession(other.id, 'hash-u');

    const upgraded = await userRepo.upgradeGuest(
      guest.id,
      { ...AN, sub: 'g-200' },
      T2,
    );

    expect(upgraded).toEqual({
      id: guest.id,
      role: 'user',
      googleSub: 'g-200',
      email: 'an@example.com',
      displayName: 'An Nguyen',
      avatarUrl: 'https://lh3.googleusercontent.com/a/an.png',
      createdAt: T0,
      updatedAt: T2,
    });
    await expect(userRepo.findById(guest.id)).resolves.toEqual(upgraded);
    await expect(sessionRepo.findById(r1.id)).resolves.toEqual({
      ...r1,
      revokedAt: T2,
    });
    await expect(sessionRepo.findById(s1.id)).resolves.toEqual({
      ...s1,
      revokedAt: T2,
    });
    await expect(sessionRepo.findById(ended.id)).resolves.toEqual({
      ...ended,
      revokedAt: T1,
    });
    await expect(sessionRepo.findById(otherSession.id)).resolves.toEqual(
      otherSession,
    );
    await expect(userRepo.findById(other.id)).resolves.toEqual(other);
  });

  it('REQ-13-3: upgradeGuest to g-100, linked to another user, rejects and changes nothing', async () => {
    const guest = await userRepo.createGuest(T0);
    const holder = await userRepo.createFromGoogle(AN, T0);
    const guestSession = await newSession(guest.id, 'hash-g');

    await expect(userRepo.upgradeGuest(guest.id, AN, T1)).rejects.toThrow();

    await expect(userRepo.findById(guest.id)).resolves.toEqual(guest);
    await expect(sessionRepo.findById(guestSession.id)).resolves.toEqual(
      guestSession,
    );
    await expect(userRepo.findById(holder.id)).resolves.toEqual(holder);
    // The guest can still be upgraded to an account nobody holds.
    await expect(
      userRepo.upgradeGuest(guest.id, { ...AN, sub: 'g-200' }, T2),
    ).resolves.toMatchObject({
      id: guest.id,
      role: 'user',
      googleSub: 'g-200',
      updatedAt: T2,
    });
  });

  it('REQ-13-3: mergeGuestInto runs transfers in the transaction, deletes the guest and its sessions, and returns U with the new profile', async () => {
    const guest = await userRepo.createGuest(T0);
    const user = await userRepo.createFromGoogle(AN, T0);
    const guestSession = await newSession(guest.id, 'hash-g');
    const userSession = await newSession(user.id, 'hash-u');
    const calls: unknown[][] = [];
    const transfer: OwnedResourceTransfer = {
      name: 'trips',
      transfer: async (from, to, tx: DbExecutor | null) => {
        const guestRows =
          tx === null
            ? []
            : await tx.select().from(users).where(eq(users.id, from));
        calls.push([from, to, tx === null, guestRows.length]);
      },
    };

    const merged = await userRepo.mergeGuestInto(
      guest.id,
      user.id,
      [transfer, transfer],
      { ...AN, name: 'An N.', picture: null },
      T1,
    );

    expect(merged).toEqual({
      id: user.id,
      role: 'user',
      googleSub: 'g-100',
      email: 'an@example.com',
      displayName: 'An N.',
      avatarUrl: null,
      createdAt: T0,
      updatedAt: T1,
    });
    expect(calls).toEqual([
      [guest.id, user.id, false, 1],
      [guest.id, user.id, false, 1],
    ]);
    await expect(userRepo.findById(user.id)).resolves.toEqual(merged);
    await expect(userRepo.findById(guest.id)).resolves.toBeNull();
    await expect(sessionRepo.findById(guestSession.id)).resolves.toBeNull();
    await expect(sessionRepo.findById(userSession.id)).resolves.toEqual(
      userSession,
    );
    expect(await db.select().from(users)).toHaveLength(1);
  });

  it('REQ-13-3: mergeGuestInto keeps the admin role of U', async () => {
    const guest = await userRepo.createGuest(T0);
    const [admin] = await db
      .insert(users)
      .values({ role: 'admin', googleSub: 'g-900', createdAt: T0 })
      .returning();
    if (admin === undefined) {
      throw new Error('admin row not inserted');
    }

    const merged = await userRepo.mergeGuestInto(
      guest.id,
      admin.id,
      [],
      { ...AN, sub: 'g-900', email: 'admin@example.com', name: 'Admin' },
      T1,
    );

    expect(merged).toEqual({
      ...admin,
      role: 'admin',
      googleSub: 'g-900',
      email: 'admin@example.com',
      displayName: 'Admin',
      avatarUrl: 'https://lh3.googleusercontent.com/a/an.png',
      updatedAt: T1,
    });
    await expect(userRepo.findById(guest.id)).resolves.toBeNull();
  });

  it('REQ-13-3: a throwing transfer rolls the whole merge back', async () => {
    const guest = await userRepo.createGuest(T0);
    const user = await userRepo.createFromGoogle(AN, T0);
    const guestSession = await newSession(guest.id, 'hash-g');
    const userSession = await newSession(user.id, 'hash-u');
    const writing: OwnedResourceTransfer = {
      name: 'lists',
      transfer: async (from, to, tx: DbExecutor | null) => {
        if (tx === null) {
          throw new Error('no transaction');
        }
        await tx
          .update(users)
          .set({ displayName: 'moved' })
          .where(eq(users.id, from));
        await tx
          .update(users)
          .set({ email: 'moved@example.com' })
          .where(eq(users.id, to));
      },
    };
    const failing: OwnedResourceTransfer = {
      name: 'trips',
      transfer: () => Promise.reject(new Error('transfer failed')),
    };

    await expect(
      userRepo.mergeGuestInto(
        guest.id,
        user.id,
        [writing, failing],
        { ...AN, name: 'An N.', picture: null },
        T1,
      ),
    ).rejects.toThrow('transfer failed');

    await expect(userRepo.findById(guest.id)).resolves.toEqual(guest);
    await expect(sessionRepo.findById(guestSession.id)).resolves.toEqual(
      guestSession,
    );
    await expect(userRepo.findById(user.id)).resolves.toEqual(user);
    await expect(sessionRepo.findById(userSession.id)).resolves.toEqual(
      userSession,
    );
  });

  it('REQ-13-3: when linking the profile fails, mergeGuestInto keeps the guest and its sessions', async () => {
    const guest = await userRepo.createGuest(T0);
    const user = await userRepo.createFromGoogle(AN, T0);
    const third = await userRepo.createFromGoogle(BA, T0);
    const guestSession = await newSession(guest.id, 'hash-g');

    await expect(
      userRepo.mergeGuestInto(
        guest.id,
        user.id,
        [],
        { ...AN, sub: 'g-300' },
        T1,
      ),
    ).rejects.toThrow();

    await expect(userRepo.findById(guest.id)).resolves.toEqual(guest);
    await expect(sessionRepo.findById(guestSession.id)).resolves.toEqual(
      guestSession,
    );
    await expect(userRepo.findById(user.id)).resolves.toEqual(user);
    await expect(userRepo.findById(third.id)).resolves.toEqual(third);
    // With the right identity the same merge goes through.
    await expect(
      userRepo.mergeGuestInto(guest.id, user.id, [], AN, T2),
    ).resolves.toEqual({ ...user, updatedAt: T2 });
    await expect(userRepo.findById(guest.id)).resolves.toBeNull();
  });
});

describe('REQ-13-1 REQ-13-5 REQ-13-6 DrizzleSessionRepository on PGlite', () => {
  let u1: string;
  let u2: string;

  beforeEach(async () => {
    u1 = (await userRepo.createGuest(T0)).id;
    u2 = (await userRepo.createGuest(T0)).id;
  });

  it('REQ-13-1: create stores an active session with a UUID id', async () => {
    const session = await newSession(u1);

    expect(session.id).toMatch(UUID);
    expect(session).toEqual({
      id: session.id,
      userId: u1,
      refreshTokenHash: 'hash-r1',
      expiresAt: EXP0,
      revokedAt: null,
      createdAt: T0,
      lastUsedAt: T0,
    });
    await expect(sessionRepo.findById(session.id)).resolves.toEqual(session);
  });

  it('REQ-13-5: findById of an unknown id is null', async () => {
    await newSession(u1);

    await expect(sessionRepo.findById(UNKNOWN_ID)).resolves.toBeNull();
  });

  it('REQ-13-5: rotate with the stored hash replaces hash, expiry and last use and answers true', async () => {
    const session = await newSession(u1);

    await expect(
      sessionRepo.rotate(session.id, 'hash-r2', EXP1, T1, 'hash-r1'),
    ).resolves.toBe(true);

    await expect(sessionRepo.findById(session.id)).resolves.toEqual({
      ...session,
      refreshTokenHash: 'hash-r2',
      expiresAt: EXP1,
      lastUsedAt: T1,
    });
  });

  it('REQ-13-5: rotate with another expected hash answers false and changes nothing', async () => {
    const session = await newSession(u1);

    await expect(
      sessionRepo.rotate(session.id, 'hash-r2', EXP1, T1, 'hash-other'),
    ).resolves.toBe(false);

    await expect(sessionRepo.findById(session.id)).resolves.toEqual(session);
  });

  it('REQ-13-5: a second rotate expecting the replaced hash answers false and keeps the first rotation', async () => {
    const session = await newSession(u1);
    await expect(
      sessionRepo.rotate(session.id, 'hash-r2', EXP1, T1, 'hash-r1'),
    ).resolves.toBe(true);

    await expect(
      sessionRepo.rotate(session.id, 'hash-r3', EXP0, T2, 'hash-r1'),
    ).resolves.toBe(false);

    await expect(sessionRepo.findById(session.id)).resolves.toEqual({
      ...session,
      refreshTokenHash: 'hash-r2',
      expiresAt: EXP1,
      lastUsedAt: T1,
    });
  });

  it('REQ-13-5: rotate of a revoked session answers false and changes nothing', async () => {
    const session = await newSession(u1);
    await sessionRepo.revoke(session.id, T1);

    await expect(
      sessionRepo.rotate(session.id, 'hash-r2', EXP1, T2, 'hash-r1'),
    ).resolves.toBe(false);

    await expect(sessionRepo.findById(session.id)).resolves.toEqual({
      ...session,
      revokedAt: T1,
    });
  });

  it('REQ-13-5: rotate of an unknown id answers false and changes nothing', async () => {
    const session = await newSession(u1);

    await expect(
      sessionRepo.rotate(UNKNOWN_ID, 'hash-r2', EXP1, T1, 'hash-r1'),
    ).resolves.toBe(false);

    await expect(sessionRepo.findById(session.id)).resolves.toEqual(session);
    await expect(sessionRepo.findById(UNKNOWN_ID)).resolves.toBeNull();
  });

  it('REQ-13-6: revoke ends one session and leaves the others', async () => {
    const r1 = await newSession(u1);
    const s1 = await newSession(u1, 'hash-s1');

    await sessionRepo.revoke(r1.id, T1);

    await expect(sessionRepo.findById(r1.id)).resolves.toEqual({
      ...r1,
      revokedAt: T1,
    });
    await expect(sessionRepo.findById(s1.id)).resolves.toEqual(s1);
  });

  it('REQ-13-6: revoking twice keeps the first end time', async () => {
    const session = await newSession(u1);

    await sessionRepo.revoke(session.id, T1);
    await sessionRepo.revoke(session.id, T2);

    await expect(sessionRepo.findById(session.id)).resolves.toMatchObject({
      revokedAt: T1,
    });
  });

  it('REQ-13-6: revoking an unknown session does nothing', async () => {
    const session = await newSession(u1);

    await expect(sessionRepo.revoke(UNKNOWN_ID, T1)).resolves.toBeUndefined();
    await expect(sessionRepo.findById(session.id)).resolves.toEqual(session);
  });

  it('REQ-13-3: revokeAllForUser ends every active session of one user only', async () => {
    const r1 = await newSession(u1);
    const s1 = await newSession(u1, 'hash-s1');
    const ended = await newSession(u1, 'hash-e1');
    await sessionRepo.revoke(ended.id, T1);
    const other = await newSession(u2, 'hash-o1');

    await sessionRepo.revokeAllForUser(u1, T2);

    await expect(sessionRepo.findById(r1.id)).resolves.toMatchObject({
      revokedAt: T2,
    });
    await expect(sessionRepo.findById(s1.id)).resolves.toMatchObject({
      revokedAt: T2,
    });
    await expect(sessionRepo.findById(ended.id)).resolves.toMatchObject({
      revokedAt: T1,
    });
    await expect(sessionRepo.findById(other.id)).resolves.toEqual(other);
  });
});
