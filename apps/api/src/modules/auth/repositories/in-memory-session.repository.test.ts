import { beforeEach, describe, expect, it } from 'vitest';
import { InMemorySessionRepository } from './in-memory-session.repository';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const U1 = '0b0e5d0a-4f6e-4c1e-9a7b-2f3c4d5e6f70';
const U2 = 'f47ac10b-58cc-4372-a567-0e02b2c3d479';
const T0 = new Date('2026-01-01T00:00:00Z');
const T1 = new Date('2026-01-10T00:00:00Z');
const T2 = new Date('2026-01-12T00:00:00Z');
const EXP0 = new Date('2026-01-31T00:00:00Z');
const EXP1 = new Date('2026-02-09T00:00:00Z');

describe('REQ-13-1 REQ-13-5 REQ-13-6 InMemorySessionRepository', () => {
  let repo: InMemorySessionRepository;
  const create = (userId = U1, hash = 'hash-r1') =>
    repo.create({
      userId,
      refreshTokenHash: hash,
      expiresAt: EXP0,
      now: T0,
    });

  beforeEach(() => {
    repo = new InMemorySessionRepository();
  });

  it('REQ-13-1: create stores an active session with a UUID id', async () => {
    const session = await create();

    expect(session.id).toMatch(UUID);
    expect(session).toEqual({
      id: session.id,
      userId: U1,
      refreshTokenHash: 'hash-r1',
      expiresAt: EXP0,
      revokedAt: null,
      createdAt: T0,
      lastUsedAt: T0,
    });
    await expect(repo.findById(session.id)).resolves.toEqual(session);
  });

  it('REQ-13-6: two sessions of one user have different ids', async () => {
    const first = await create();
    const second = await create(U1, 'hash-s1');

    expect(first.id).not.toBe(second.id);
    expect(repo.sessions.size).toBe(2);
  });

  it('REQ-13-5: findById of an unknown id is null', async () => {
    await create();

    await expect(repo.findById(U2)).resolves.toBeNull();
  });

  it('REQ-13-5: rotate with the stored hash replaces hash, expiry and last use and answers true', async () => {
    const session = await create();

    await expect(
      repo.rotate(session.id, 'hash-r2', EXP1, T1, 'hash-r1'),
    ).resolves.toBe(true);

    await expect(repo.findById(session.id)).resolves.toEqual({
      ...session,
      refreshTokenHash: 'hash-r2',
      expiresAt: EXP1,
      lastUsedAt: T1,
    });
  });

  it('REQ-13-5: rotate with another expected hash answers false and changes nothing', async () => {
    const session = await create();

    await expect(
      repo.rotate(session.id, 'hash-r2', EXP1, T1, 'hash-other'),
    ).resolves.toBe(false);

    await expect(repo.findById(session.id)).resolves.toEqual(session);
  });

  it('REQ-13-5: a second rotate expecting the replaced hash answers false and keeps the first rotation', async () => {
    const session = await create();
    await expect(
      repo.rotate(session.id, 'hash-r2', EXP1, T1, 'hash-r1'),
    ).resolves.toBe(true);

    await expect(
      repo.rotate(session.id, 'hash-r3', EXP0, T2, 'hash-r1'),
    ).resolves.toBe(false);

    await expect(repo.findById(session.id)).resolves.toEqual({
      ...session,
      refreshTokenHash: 'hash-r2',
      expiresAt: EXP1,
      lastUsedAt: T1,
    });
  });

  it('REQ-13-5: rotate of a revoked session answers false and changes nothing', async () => {
    const session = await create();
    await repo.revoke(session.id, T1);

    await expect(
      repo.rotate(session.id, 'hash-r2', EXP1, T2, 'hash-r1'),
    ).resolves.toBe(false);

    await expect(repo.findById(session.id)).resolves.toEqual({
      ...session,
      revokedAt: T1,
    });
  });

  it('REQ-13-5: rotate of an unknown id answers false and changes nothing', async () => {
    const session = await create();

    await expect(repo.rotate(U2, 'hash-r2', EXP1, T1, 'hash-r1')).resolves.toBe(
      false,
    );

    await expect(repo.findById(session.id)).resolves.toEqual(session);
    await expect(repo.findById(U2)).resolves.toBeNull();
    expect(repo.sessions.size).toBe(1);
  });

  it('REQ-13-6: revoke ends one session and leaves the others', async () => {
    const r1 = await create();
    const s1 = await create(U1, 'hash-s1');

    await repo.revoke(r1.id, T1);

    await expect(repo.findById(r1.id)).resolves.toEqual({
      ...r1,
      revokedAt: T1,
    });
    await expect(repo.findById(s1.id)).resolves.toEqual(s1);
  });

  it('REQ-13-6: revoking twice keeps the first end time', async () => {
    const session = await create();

    await repo.revoke(session.id, T1);
    await repo.revoke(session.id, T2);

    await expect(repo.findById(session.id)).resolves.toMatchObject({
      revokedAt: T1,
    });
  });

  it('REQ-13-6: revoking an unknown session does nothing', async () => {
    const session = await create();

    await expect(repo.revoke(U2, T1)).resolves.toBeUndefined();
    await expect(repo.findById(session.id)).resolves.toEqual(session);
    expect(repo.sessions.size).toBe(1);
  });

  it('REQ-13-3: revokeAllForUser ends every active session of one user only', async () => {
    const r1 = await create();
    const s1 = await create(U1, 'hash-s1');
    const ended = await create(U1, 'hash-e1');
    await repo.revoke(ended.id, T1);
    const other = await create(U2, 'hash-o1');

    await repo.revokeAllForUser(U1, T2);

    await expect(repo.findById(r1.id)).resolves.toMatchObject({
      revokedAt: T2,
    });
    await expect(repo.findById(s1.id)).resolves.toMatchObject({
      revokedAt: T2,
    });
    await expect(repo.findById(ended.id)).resolves.toMatchObject({
      revokedAt: T1,
    });
    await expect(repo.findById(other.id)).resolves.toEqual(other);
  });

  it('REQ-13-3: deleteAllForUser drops the sessions of a deleted user only', async () => {
    const r1 = await create();
    const s1 = await create(U1, 'hash-s1');
    const other = await create(U2, 'hash-o1');

    repo.deleteAllForUser(U1);

    await expect(repo.findById(r1.id)).resolves.toBeNull();
    await expect(repo.findById(s1.id)).resolves.toBeNull();
    await expect(repo.findById(other.id)).resolves.toEqual(other);
    expect(repo.sessions.size).toBe(1);
  });
});
