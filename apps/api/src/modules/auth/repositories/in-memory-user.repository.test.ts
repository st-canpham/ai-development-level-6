import type { GoogleIdentity } from '@travel/core';
import { beforeEach, describe, expect, it } from 'vitest';
import { InMemoryUserRepository } from './in-memory-user.repository';
import type { OwnedResourceTransfer } from './owned-resource-transfer.interface';
import type { UserRecord } from './user.repository.interface';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const T0 = new Date('2026-01-01T00:00:00Z');
const T1 = new Date('2026-01-10T00:00:00Z');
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

describe('REQ-13-1 REQ-13-2 REQ-13-3 InMemoryUserRepository', () => {
  let deleted: string[];
  let revoked: [string, Date][];
  let repo: InMemoryUserRepository;

  beforeEach(() => {
    deleted = [];
    revoked = [];
    repo = new InMemoryUserRepository(
      (id) => {
        deleted.push(id);
      },
      (id, now) => {
        revoked.push([id, now]);
      },
    );
  });

  it('REQ-13-1: createGuest makes a guest with a UUID and no profile', async () => {
    const guest = await repo.createGuest(T0);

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
    await expect(repo.findById(guest.id)).resolves.toEqual(guest);
    expect(repo.users.size).toBe(1);
  });

  it('REQ-13-1: two guests are two users', async () => {
    const first = await repo.createGuest(T0);
    const second = await repo.createGuest(T0);

    expect(first.id).not.toBe(second.id);
    expect(repo.users.size).toBe(2);
  });

  it('REQ-13-4: findById of an unknown id is null', async () => {
    await repo.createGuest(T0);

    await expect(
      repo.findById('0b0e5d0a-4f6e-4c1e-9a7b-2f3c4d5e6f70'),
    ).resolves.toBeNull();
  });

  it('REQ-13-2: createFromGoogle makes a user linked to g-100', async () => {
    const user = await repo.createFromGoogle(AN, T0);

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
    await expect(repo.findByGoogleSub('g-100')).resolves.toEqual(user);
    await expect(repo.findById(user.id)).resolves.toEqual(user);
  });

  it('REQ-13-2: findByGoogleSub of an unlinked account is null', async () => {
    await repo.createFromGoogle(AN, T0);
    await repo.createGuest(T0);

    await expect(repo.findByGoogleSub('g-200')).resolves.toBeNull();
  });

  it('REQ-13-2: linkGoogleProfile refreshes the name of a returning user', async () => {
    const user = await repo.createFromGoogle(AN, T0);

    const updated = await repo.linkGoogleProfile(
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
    await expect(repo.findById(user.id)).resolves.toEqual(updated);
  });

  it('REQ-13-3: linkGoogleProfile upgrades a guest in place, keeping its id', async () => {
    const guest = await repo.createGuest(T0);

    const upgraded = await repo.linkGoogleProfile(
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
    await expect(repo.findByGoogleSub('g-200')).resolves.toEqual(upgraded);
    expect(repo.users.size).toBe(1);
  });

  it('REQ-13-2: linkGoogleProfile keeps the admin role', async () => {
    const adminRecord: UserRecord = {
      id: 'a0000000-0000-4000-8000-000000000001',
      role: 'admin',
      googleSub: 'g-900',
      email: 'admin@example.com',
      displayName: 'Admin',
      avatarUrl: null,
      createdAt: T0,
      updatedAt: T0,
    };
    repo.users.set(adminRecord.id, adminRecord);

    const updated = await repo.linkGoogleProfile(
      adminRecord.id,
      { ...AN, sub: 'g-900', email: 'admin@example.com', name: 'Admin 2' },
      T1,
    );

    expect(updated.role).toBe('admin');
    expect(updated.displayName).toBe('Admin 2');
  });

  it('REQ-13-3: linkGoogleProfile to g-100, linked to another user, rejects and changes nothing', async () => {
    const holder = await repo.createFromGoogle(AN, T0);
    const other = await repo.createFromGoogle(BA, T0);

    await expect(
      repo.linkGoogleProfile(other.id, { ...BA, sub: 'g-100' }, T1),
    ).rejects.toThrow();

    await expect(repo.findById(other.id)).resolves.toEqual(other);
    await expect(repo.findByGoogleSub('g-100')).resolves.toEqual(holder);
    await expect(repo.findByGoogleSub('g-300')).resolves.toEqual(other);
  });

  it('REQ-13-3: upgradeGuest links g-200 to the guest and revokes the sessions of the guest only', async () => {
    const guest = await repo.createGuest(T0);
    const other = await repo.createFromGoogle(AN, T0);

    const upgraded = await repo.upgradeGuest(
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
    await expect(repo.findById(guest.id)).resolves.toEqual(upgraded);
    await expect(repo.findById(other.id)).resolves.toEqual(other);
    expect(revoked).toEqual([[guest.id, T1]]);
    expect(deleted).toEqual([]);
    expect(repo.users.size).toBe(2);
  });

  it('REQ-13-3: upgradeGuest to g-100, linked to another user, rejects and changes nothing', async () => {
    const guest = await repo.createGuest(T0);
    const holder = await repo.createFromGoogle(AN, T0);

    await expect(repo.upgradeGuest(guest.id, AN, T1)).rejects.toThrow();

    await expect(repo.findById(guest.id)).resolves.toEqual(guest);
    await expect(repo.findById(holder.id)).resolves.toEqual(holder);
    await expect(repo.findByGoogleSub('g-100')).resolves.toEqual(holder);
    expect(revoked).toEqual([]);
    // The guest can still be upgraded to an account nobody holds.
    await expect(
      repo.upgradeGuest(guest.id, { ...AN, sub: 'g-200' }, T1),
    ).resolves.toMatchObject({ id: guest.id, googleSub: 'g-200' });
    expect(revoked).toEqual([[guest.id, T1]]);
  });

  it('REQ-13-3: mergeGuestInto runs every transfer, deletes the guest and returns U with the new profile', async () => {
    const guest = await repo.createGuest(T0);
    const user = await repo.createFromGoogle(AN, T0);
    const calls: unknown[][] = [];
    const transfer = (name: string): OwnedResourceTransfer => ({
      name,
      transfer: (from, to, tx) => {
        calls.push([name, from, to, tx, repo.users.has(from)]);
        return Promise.resolve();
      },
    });

    const merged = await repo.mergeGuestInto(
      guest.id,
      user.id,
      [transfer('trips'), transfer('lists')],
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
      ['trips', guest.id, user.id, null, true],
      ['lists', guest.id, user.id, null, true],
    ]);
    await expect(repo.findById(guest.id)).resolves.toBeNull();
    await expect(repo.findById(user.id)).resolves.toEqual(merged);
    expect(deleted).toEqual([guest.id]);
    expect(revoked).toEqual([]);
    expect(repo.users.size).toBe(1);
  });

  it('REQ-13-3: mergeGuestInto with no transfers still deletes the guest', async () => {
    const guest = await repo.createGuest(T0);
    const user = await repo.createFromGoogle(AN, T0);

    await expect(
      repo.mergeGuestInto(guest.id, user.id, [], AN, T1),
    ).resolves.toEqual({ ...user, updatedAt: T1 });

    await expect(repo.findById(guest.id)).resolves.toBeNull();
    expect(deleted).toEqual([guest.id]);
  });

  it('REQ-13-3: mergeGuestInto keeps the admin role of U', async () => {
    const guest = await repo.createGuest(T0);
    const adminRecord: UserRecord = {
      id: 'a0000000-0000-4000-8000-000000000001',
      role: 'admin',
      googleSub: 'g-900',
      email: 'admin@example.com',
      displayName: 'Admin',
      avatarUrl: null,
      createdAt: T0,
      updatedAt: T0,
    };
    repo.users.set(adminRecord.id, adminRecord);

    await expect(
      repo.mergeGuestInto(
        guest.id,
        adminRecord.id,
        [],
        { ...AN, sub: 'g-900', email: 'admin@example.com', name: 'Admin 2' },
        T1,
      ),
    ).resolves.toEqual({
      ...adminRecord,
      displayName: 'Admin 2',
      avatarUrl: 'https://lh3.googleusercontent.com/a/an.png',
      updatedAt: T1,
    });
    expect(deleted).toEqual([guest.id]);
  });

  it('REQ-13-3: a failing transfer keeps the guest', async () => {
    const guest = await repo.createGuest(T0);
    const user = await repo.createFromGoogle(AN, T0);
    const failing: OwnedResourceTransfer = {
      name: 'trips',
      transfer: () => Promise.reject(new Error('transfer failed')),
    };

    await expect(
      repo.mergeGuestInto(guest.id, user.id, [failing], AN, T1),
    ).rejects.toThrow('transfer failed');

    await expect(repo.findById(guest.id)).resolves.toEqual(guest);
    expect(deleted).toEqual([]);
  });
});
