import { beforeEach, describe, expect, it } from 'vitest';
import { InMemoryTripRepository } from './in-memory-trip.repository';
import type { NewTrip, TripRecord } from './trip.repository.interface';

// OpenSpec change add-trips (PBI-46): the in-memory TripRepository that the
// service tests run on. Same contract as the PostgreSQL one
// (trip.repository.interface.ts), which test/trips.e2e.test.ts exercises.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const G1 = '00000000-0000-4000-8000-0000000000a1';
const G2 = '00000000-0000-4000-8000-0000000000a2';
const U1 = '00000000-0000-4000-8000-0000000000b1';
const UNKNOWN_ID = '3f2b8c1e-5d4a-4e6f-9a7b-1c2d3e4f5a6b';
const T0 = new Date('2026-01-01T00:00:00Z');
const T1 = new Date('2026-01-01T00:00:01Z');
const T2 = new Date('2026-01-02T00:00:00Z');

const newTrip = (ownerId: string, changes: Partial<NewTrip> = {}): NewTrip => ({
  ownerId,
  name: 'Huế',
  destinationRefId: 'fake-cau-rong',
  dayCount: 2,
  startDate: null,
  ...changes,
});

const namesOf = (trips: TripRecord[]): (string | null)[] =>
  trips.map((trip) => trip.name);

let repository: InMemoryTripRepository;

beforeEach(() => {
  repository = new InMemoryTripRepository();
});

describe('REQ-46-1 InMemoryTripRepository.create and findById', () => {
  it('REQ-46-1: create stores the trip with a UUID id and createdAt equal to updatedAt', async () => {
    const trip = await repository.create(
      newTrip(G1, { name: 'Đà Nẵng 3 ngày', dayCount: 3 }),
      T0,
    );

    expect(trip.id).toMatch(UUID);
    expect(trip).toEqual({
      id: trip.id,
      ownerId: G1,
      name: 'Đà Nẵng 3 ngày',
      destinationRefId: 'fake-cau-rong',
      dayCount: 3,
      startDate: null,
      createdAt: T0,
      updatedAt: T0,
    });
    await expect(repository.findById(trip.id)).resolves.toEqual(trip);
  });

  it('REQ-46-1: a trip without a name is stored with the place reference fake-cau-rong, a null name and no other field of the map provider', async () => {
    const trip = await repository.create(
      newTrip(G1, { name: null, dayCount: 3 }),
      T0,
    );

    const stored = await repository.findById(trip.id);

    expect(stored).toEqual({
      id: trip.id,
      ownerId: G1,
      name: null,
      destinationRefId: 'fake-cau-rong',
      dayCount: 3,
      startDate: null,
      createdAt: T0,
      updatedAt: T0,
    });
    expect(Object.keys(stored ?? {}).sort()).toEqual([
      'createdAt',
      'dayCount',
      'destinationRefId',
      'id',
      'name',
      'ownerId',
      'startDate',
      'updatedAt',
    ]);
  });

  it('REQ-46-4: { dayCount: 5 } on a trip without a name keeps the name null', async () => {
    const trip = await repository.create(newTrip(G1, { name: null }), T0);

    const updated = await repository.update(trip.id, { dayCount: 5 }, T1);

    expect(updated).toEqual({ ...trip, dayCount: 5, updatedAt: T1 });
    expect(updated?.name).toBeNull();
  });

  it('REQ-46-4: { name: "Huế mùa xuân" } names a trip that had no name', async () => {
    const trip = await repository.create(newTrip(G1, { name: null }), T0);

    const updated = await repository.update(
      trip.id,
      { name: 'Huế mùa xuân' },
      T1,
    );

    expect(updated).toEqual({ ...trip, name: 'Huế mùa xuân', updatedAt: T1 });
  });

  it('REQ-46-1: create keeps the start date 2027-01-15', async () => {
    const trip = await repository.create(
      newTrip(G1, { startDate: '2027-01-15' }),
      T0,
    );

    expect(trip.startDate).toBe('2027-01-15');
    await expect(repository.findById(trip.id)).resolves.toEqual(trip);
  });

  it('REQ-46-1: two trips with the same fields are two trips with two ids', async () => {
    const first = await repository.create(newTrip(G1), T0);
    const second = await repository.create(newTrip(G1), T0);

    expect(second.id).not.toBe(first.id);
    await expect(repository.findById(first.id)).resolves.toEqual(first);
    await expect(repository.findById(second.id)).resolves.toEqual(second);
  });

  it('REQ-46-3: findById answers the trip whoever owns it, and null for an id no trip has', async () => {
    const trip = await repository.create(newTrip(G2), T0);

    await expect(repository.findById(trip.id)).resolves.toEqual(trip);
    await expect(repository.findById(UNKNOWN_ID)).resolves.toBeNull();
  });

  it('REQ-46-3: findById in an empty repository is null', async () => {
    await expect(repository.findById(UNKNOWN_ID)).resolves.toBeNull();
  });
});

describe('REQ-46-3 InMemoryTripRepository.listByOwner', () => {
  it('REQ-46-3: lists "Đà Lạt" before "Huế" when "Huế" was created first', async () => {
    const hue = await repository.create(newTrip(G1, { name: 'Huế' }), T0);
    const daLat = await repository.create(newTrip(G1, { name: 'Đà Lạt' }), T1);

    await expect(repository.listByOwner(G1)).resolves.toEqual([daLat, hue]);
  });

  it('REQ-46-3: the order is by creation time, not by the order of the calls', async () => {
    const newest = await repository.create(newTrip(G1, { name: 'Sa Pa' }), T2);
    const oldest = await repository.create(newTrip(G1, { name: 'Huế' }), T0);
    const middle = await repository.create(newTrip(G1, { name: 'Đà Lạt' }), T1);

    await expect(repository.listByOwner(G1)).resolves.toEqual([
      newest,
      middle,
      oldest,
    ]);
  });

  it('REQ-46-3: trips created at the same instant are listed by id', async () => {
    const created = [
      await repository.create(newTrip(G1, { name: 'A' }), T0),
      await repository.create(newTrip(G1, { name: 'B' }), T0),
      await repository.create(newTrip(G1, { name: 'C' }), T0),
      await repository.create(newTrip(G1, { name: 'D' }), T0),
    ];
    const byId = [...created].sort((a, b) => (a.id < b.id ? -1 : 1));

    await expect(repository.listByOwner(G1)).resolves.toEqual(byId);
  });

  it('REQ-46-3: an owner without trips gets []', async () => {
    await repository.create(newTrip(G2, { name: 'Phú Quốc' }), T0);

    await expect(repository.listByOwner(G1)).resolves.toEqual([]);
  });

  it('REQ-46-3: the trip "Phú Quốc" of G2 is not in the list of G1', async () => {
    const phuQuoc = await repository.create(
      newTrip(G2, { name: 'Phú Quốc' }),
      T0,
    );
    const hue = await repository.create(newTrip(G1, { name: 'Huế' }), T1);

    await expect(repository.listByOwner(G1)).resolves.toEqual([hue]);
    await expect(repository.listByOwner(G2)).resolves.toEqual([phuQuoc]);
  });

  it('REQ-46-3: a rename does not move a trip in the list', async () => {
    const hue = await repository.create(newTrip(G1, { name: 'Huế' }), T0);
    await repository.create(newTrip(G1, { name: 'Đà Lạt' }), T1);

    await repository.update(hue.id, { name: 'Huế mùa xuân' }, T2);

    expect(namesOf(await repository.listByOwner(G1))).toEqual([
      'Đà Lạt',
      'Huế mùa xuân',
    ]);
  });
});

describe('REQ-46-4 InMemoryTripRepository.update', () => {
  it('REQ-46-4: { name } changes the name and updatedAt only', async () => {
    const trip = await repository.create(
      newTrip(G1, { startDate: '2027-01-15' }),
      T0,
    );

    const updated = await repository.update(
      trip.id,
      { name: 'Huế mùa xuân' },
      T2,
    );

    expect(updated).toEqual({ ...trip, name: 'Huế mùa xuân', updatedAt: T2 });
    await expect(repository.findById(trip.id)).resolves.toEqual(updated);
  });

  it('REQ-46-4: { dayCount: 5 } changes the number of days and keeps the name', async () => {
    const trip = await repository.create(newTrip(G1), T0);

    const updated = await repository.update(trip.id, { dayCount: 5 }, T1);

    expect(updated).toEqual({ ...trip, dayCount: 5, updatedAt: T1 });
    await expect(repository.findById(trip.id)).resolves.toEqual(updated);
  });

  it('REQ-46-4: { startDate: null } clears the start date 2027-01-15', async () => {
    const trip = await repository.create(
      newTrip(G1, { startDate: '2027-01-15' }),
      T0,
    );

    const updated = await repository.update(trip.id, { startDate: null }, T1);

    expect(updated).toEqual({ ...trip, startDate: null, updatedAt: T1 });
    await expect(repository.findById(trip.id)).resolves.toEqual(updated);
  });

  it('REQ-46-4: { startDate: "2027-01-15" } sets the start date of a trip without one', async () => {
    const trip = await repository.create(newTrip(G1), T0);

    const updated = await repository.update(
      trip.id,
      { startDate: '2027-01-15' },
      T1,
    );

    expect(updated).toEqual({
      ...trip,
      startDate: '2027-01-15',
      updatedAt: T1,
    });
  });

  it('REQ-46-4: the three fields at once', async () => {
    const trip = await repository.create(newTrip(G1), T0);

    const updated = await repository.update(
      trip.id,
      { name: 'Sa Pa', dayCount: 30, startDate: '2028-02-29' },
      T2,
    );

    expect(updated).toEqual({
      ...trip,
      name: 'Sa Pa',
      dayCount: 30,
      startDate: '2028-02-29',
      updatedAt: T2,
    });
  });

  it('REQ-46-4: another trip of the same owner is not changed', async () => {
    const hue = await repository.create(newTrip(G1, { name: 'Huế' }), T0);
    const daLat = await repository.create(newTrip(G1, { name: 'Đà Lạt' }), T0);

    await repository.update(hue.id, { name: 'Huế mùa xuân', dayCount: 7 }, T1);

    await expect(repository.findById(daLat.id)).resolves.toEqual(daLat);
  });

  it('REQ-46-4: an id no trip has answers null and changes nothing', async () => {
    const trip = await repository.create(newTrip(G1), T0);

    await expect(
      repository.update(UNKNOWN_ID, { name: 'Của tôi' }, T1),
    ).resolves.toBeNull();

    await expect(repository.findById(trip.id)).resolves.toEqual(trip);
    await expect(repository.findById(UNKNOWN_ID)).resolves.toBeNull();
  });
});

describe('REQ-46-5 InMemoryTripRepository.delete', () => {
  it('REQ-46-5: deletes "Huế", answers true and keeps "Đà Lạt"', async () => {
    const hue = await repository.create(newTrip(G1, { name: 'Huế' }), T0);
    const daLat = await repository.create(newTrip(G1, { name: 'Đà Lạt' }), T1);

    await expect(repository.delete(hue.id)).resolves.toBe(true);

    await expect(repository.findById(hue.id)).resolves.toBeNull();
    await expect(repository.listByOwner(G1)).resolves.toEqual([daLat]);
  });

  it('REQ-46-5: deleting the same trip a second time answers false', async () => {
    const hue = await repository.create(newTrip(G1), T0);
    await repository.delete(hue.id);

    await expect(repository.delete(hue.id)).resolves.toBe(false);
  });

  it('REQ-46-5: an id no trip has answers false and deletes nothing', async () => {
    const hue = await repository.create(newTrip(G1), T0);

    await expect(repository.delete(UNKNOWN_ID)).resolves.toBe(false);

    await expect(repository.listByOwner(G1)).resolves.toEqual([hue]);
  });
});

describe('REQ-46-7 InMemoryTripRepository.transferOwner', () => {
  it('REQ-46-7: every trip of G2 becomes a trip of U1, with no other field changed', async () => {
    const hue = await repository.create(newTrip(U1, { name: 'Huế' }), T0);
    const daLat = await repository.create(
      newTrip(G2, { name: 'Đà Lạt', startDate: '2027-01-15' }),
      T1,
    );
    const saPa = await repository.create(
      newTrip(G2, { name: 'Sa Pa', dayCount: 5 }),
      T2,
    );

    await expect(
      repository.transferOwner(G2, U1, null),
    ).resolves.toBeUndefined();

    await expect(repository.findById(daLat.id)).resolves.toEqual({
      ...daLat,
      ownerId: U1,
    });
    await expect(repository.findById(saPa.id)).resolves.toEqual({
      ...saPa,
      ownerId: U1,
    });
    await expect(repository.listByOwner(U1)).resolves.toEqual([
      { ...saPa, ownerId: U1 },
      { ...daLat, ownerId: U1 },
      hue,
    ]);
    await expect(repository.listByOwner(G2)).resolves.toEqual([]);
  });

  it('REQ-46-7: the trips of another guest stay where they are', async () => {
    const ofG1 = await repository.create(newTrip(G1, { name: 'Phú Quốc' }), T0);
    await repository.create(newTrip(G2, { name: 'Đà Lạt' }), T0);

    await repository.transferOwner(G2, U1, null);

    await expect(repository.listByOwner(G1)).resolves.toEqual([ofG1]);
    expect(namesOf(await repository.listByOwner(U1))).toEqual(['Đà Lạt']);
  });

  it('REQ-46-7: a guest without trips moves nothing', async () => {
    const hue = await repository.create(newTrip(U1, { name: 'Huế' }), T0);

    await expect(
      repository.transferOwner(G2, U1, null),
    ).resolves.toBeUndefined();

    await expect(repository.listByOwner(U1)).resolves.toEqual([hue]);
  });
});
