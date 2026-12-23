import { HttpException } from '@nestjs/common';
import type { Principal } from '@travel/core';
import { TripSchema, type Trip } from '@travel/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MapProviderError,
  type MapProvider,
  type Place,
} from '../../providers/map/map-provider.interface';
import { InMemoryTripRepository } from './repositories/in-memory-trip.repository';
import { TripsService } from './trips.service';

// OpenSpec change add-trips (PBI-46): the trip use cases on the in-memory
// repository and a stubbed map port. The 400 of `POST /trips` (validation
// pipe) and the 401 of every endpoint (guard) are in test/trips.e2e.test.ts.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const G1: Principal = {
  userId: '00000000-0000-4000-8000-0000000000a1',
  role: 'guest',
};
const G2: Principal = {
  userId: '00000000-0000-4000-8000-0000000000a2',
  role: 'guest',
};
const U1: Principal = {
  userId: '00000000-0000-4000-8000-0000000000b1',
  role: 'user',
};
const UNKNOWN_ID = '3f2b8c1e-5d4a-4e6f-9a7b-1c2d3e4f5a6b';
const T0 = new Date('2026-01-01T00:00:00Z');
const T1 = new Date('2026-01-01T00:00:01Z');
const T2 = new Date('2026-01-02T08:30:00Z');
const T0_TEXT = '2026-01-01T00:00:00.000Z';
const T2_TEXT = '2026-01-02T08:30:00.000Z';

const CAU_RONG: Place = {
  placeId: 'fake-cau-rong',
  name: 'Cầu Rồng',
  address: 'Phường Hải Châu, Thành phố Đà Nẵng',
  location: { lat: 16.0611, lng: 108.2272 },
};
const HO_XUAN_HUONG: Place = {
  placeId: 'fake-ho-xuan-huong',
  name: 'Hồ Xuân Hương',
  address: 'Phường Xuân Hương - Đà Lạt, Tỉnh Lâm Đồng',
  location: { lat: 11.9412, lng: 108.4449 },
};
const PLACES = [CAU_RONG, HO_XUAN_HUONG];
const CAU_RONG_DESTINATION = {
  name: 'Cầu Rồng',
  address: 'Phường Hải Châu, Thành phố Đà Nẵng',
  location: { lat: 16.0611, lng: 108.2272 },
};

const PLACE_NOT_FOUND = {
  statusCode: 404,
  code: 'PLACE_NOT_FOUND',
  message: 'Place not found',
};
const UNAVAILABLE = {
  statusCode: 502,
  code: 'MAP_PROVIDER_UNAVAILABLE',
  message: 'Map provider unavailable',
};
const RESOURCE_NOT_FOUND = {
  statusCode: 404,
  code: 'RESOURCE_NOT_FOUND',
  message: 'Resource not found',
};

const notUsed = (): Promise<never> =>
  Promise.reject(new Error('not used by the trips service'));

/** The rejection of a use case, whether it throws or rejects. */
const failureOf = async (run: () => Promise<unknown>): Promise<unknown> => {
  try {
    await run();
  } catch (error) {
    return error;
  }
  throw new Error('expected the call to fail');
};

const expectHttpError = (
  error: unknown,
  body: { statusCode: number; code: string; message: string },
): void => {
  expect(error).toBeInstanceOf(HttpException);
  const exception = error as HttpException;
  expect(exception.getStatus()).toBe(body.statusCode);
  expect(exception.getResponse()).toEqual(body);
};

const expectBadRequest = (error: unknown): void => {
  expect(error).toBeInstanceOf(HttpException);
  expect((error as HttpException).getStatus()).toBe(400);
};

let repository: InMemoryTripRepository;
let clock: { now: Date };
let getPlace: ReturnType<typeof vi.fn<MapProvider['getPlace']>>;
let map: MapProvider;
let service: TripsService;

beforeEach(() => {
  repository = new InMemoryTripRepository();
  clock = { now: T0 };
  getPlace = vi.fn<MapProvider['getPlace']>((placeId) =>
    Promise.resolve(PLACES.find((place) => place.placeId === placeId) ?? null),
  );
  map = {
    autocompletePlaces: vi.fn<MapProvider['autocompletePlaces']>(notUsed),
    getPlace,
    distanceMatrix: vi.fn<MapProvider['distanceMatrix']>(notUsed),
    getRoute: vi.fn<MapProvider['getRoute']>(notUsed),
  };
  service = new TripsService(repository, map, () => clock.now);
});

/** A trip to Cầu Rồng named `name`, made through the service at `at`. */
const createTrip = async (
  owner: Principal,
  name: string,
  rest: { dayCount?: number; startDate?: string | null; at?: Date } = {},
): Promise<Trip> => {
  clock.now = rest.at ?? clock.now;
  return service.create(owner, {
    destinationPlaceId: 'fake-cau-rong',
    name,
    dayCount: rest.dayCount ?? 2,
    ...(rest.startDate === undefined ? {} : { startDate: rest.startDate }),
  });
};

const namesOf = (trips: Trip[]): string[] => trips.map((trip) => trip.name);

describe('REQ-46-1 TripsService.create', () => {
  it('REQ-46-1: guest G1 creating { destinationPlaceId: "fake-cau-rong", dayCount: 3 } gets the trip "Cầu Rồng" with the destination of the map provider', async () => {
    const trip = await service.create(G1, {
      destinationPlaceId: 'fake-cau-rong',
      dayCount: 3,
    });

    expect(trip.id).toMatch(UUID);
    expect(trip).toEqual({
      id: trip.id,
      name: 'Cầu Rồng',
      destination: CAU_RONG_DESTINATION,
      dayCount: 3,
      startDate: null,
      createdAt: T0_TEXT,
      updatedAt: T0_TEXT,
    });
    expect(trip.createdAt).toBe(trip.updatedAt);
    expect(TripSchema.safeParse(trip).success).toBe(true);
    await expect(service.get(G1, trip.id)).resolves.toEqual(trip);
  });

  it('REQ-46-1: the map provider is asked once, for the place fake-cau-rong', async () => {
    await service.create(G1, {
      destinationPlaceId: 'fake-cau-rong',
      dayCount: 3,
    });

    expect(getPlace.mock.calls).toEqual([['fake-cau-rong']]);
    expect(map.autocompletePlaces).not.toHaveBeenCalled();
  });

  it('REQ-46-1: the stored trip is owned by the caller and keeps the place reference', async () => {
    clock.now = T2;

    const trip = await service.create(G1, {
      destinationPlaceId: 'fake-cau-rong',
      dayCount: 3,
    });

    await expect(repository.findById(trip.id)).resolves.toEqual({
      id: trip.id,
      ownerId: G1.userId,
      name: 'Cầu Rồng',
      destinationName: 'Cầu Rồng',
      destinationAddress: 'Phường Hải Châu, Thành phố Đà Nẵng',
      destinationLat: 16.0611,
      destinationLng: 108.2272,
      destinationRefId: 'fake-cau-rong',
      dayCount: 3,
      startDate: null,
      createdAt: T2,
      updatedAt: T2,
    });
    expect(trip.createdAt).toBe(T2_TEXT);
  });

  it('REQ-46-1: user U1 creating a trip named "Đà Lạt mùa xuân" for fake-ho-xuan-huong from 2027-01-15 keeps the name and the date', async () => {
    const trip = await service.create(U1, {
      destinationPlaceId: 'fake-ho-xuan-huong',
      name: 'Đà Lạt mùa xuân',
      dayCount: 2,
      startDate: '2027-01-15',
    });

    expect(trip).toEqual({
      id: trip.id,
      name: 'Đà Lạt mùa xuân',
      destination: {
        name: 'Hồ Xuân Hương',
        address: 'Phường Xuân Hương - Đà Lạt, Tỉnh Lâm Đồng',
        location: { lat: 11.9412, lng: 108.4449 },
      },
      dayCount: 2,
      startDate: '2027-01-15',
      createdAt: T0_TEXT,
      updatedAt: T0_TEXT,
    });
    expect((await repository.findById(trip.id))?.ownerId).toBe(U1.userId);
  });

  it('REQ-46-1: startDate null in the body is a trip without a start date', async () => {
    const trip = await service.create(G1, {
      destinationPlaceId: 'fake-cau-rong',
      dayCount: 1,
      startDate: null,
    });

    expect(trip.startDate).toBeNull();
    expect(trip.dayCount).toBe(1);
  });

  it('REQ-46-1: a place the map provider does not know (fake-khong-co) is 404 PLACE_NOT_FOUND and no trip is created', async () => {
    const error = await failureOf(() =>
      service.create(G1, { destinationPlaceId: 'fake-khong-co', dayCount: 3 }),
    );

    expectHttpError(error, PLACE_NOT_FOUND);
    expect(getPlace.mock.calls).toEqual([['fake-khong-co']]);
    expect(repository.trips.size).toBe(0);
    await expect(service.list(G1)).resolves.toEqual({ trips: [] });
  });

  it('REQ-46-1: a map provider that fails is 502 MAP_PROVIDER_UNAVAILABLE and no trip is created', async () => {
    getPlace.mockRejectedValue(
      new MapProviderError('VietMap answered 423 for apikey=secret'),
    );

    const error = await failureOf(() =>
      service.create(G1, { destinationPlaceId: 'fake-cau-rong', dayCount: 3 }),
    );

    expectHttpError(error, UNAVAILABLE);
    expect(
      JSON.stringify((error as HttpException).getResponse()),
    ).not.toContain('secret');
    expect(repository.trips.size).toBe(0);
    await expect(service.list(G1)).resolves.toEqual({ trips: [] });
  });

  it('REQ-46-1: an error that is not a MapProviderError is not answered as 502, and no trip is created', async () => {
    const bug = new TypeError('a bug in the adapter');
    getPlace.mockRejectedValue(bug);

    const error = await failureOf(() =>
      service.create(G1, { destinationPlaceId: 'fake-cau-rong', dayCount: 3 }),
    );

    expect(error).toBe(bug);
    expect(repository.trips.size).toBe(0);
  });
});

// Review correction: without a `name`, the trip is named with the first 100
// characters of the destination's name, so the name fits the limit of REQ-46-2.
describe('REQ-46-1 TripsService.create default name of a long destination', () => {
  const longPlace = (length: number): Place => ({
    placeId: 'fake-ten-dai',
    name: 'a'.repeat(length),
    address: 'Phường Hải Châu, Thành phố Đà Nẵng',
    location: { lat: 16.0611, lng: 108.2272 },
  });

  it('REQ-46-1: a place named 120 characters "a" and no name in the body gives a name of 100 "a" and destination.name of 120 "a"', async () => {
    getPlace.mockResolvedValue(longPlace(120));

    const trip = await service.create(G1, {
      destinationPlaceId: 'fake-ten-dai',
      dayCount: 3,
    });

    expect(trip.name).toBe('a'.repeat(100));
    expect(trip.destination.name).toBe('a'.repeat(120));
    expect(TripSchema.safeParse(trip).success).toBe(true);
    const stored = await repository.findById(trip.id);
    expect(stored?.name).toBe('a'.repeat(100));
    expect(stored?.destinationName).toBe('a'.repeat(120));
    await expect(service.get(G1, trip.id)).resolves.toEqual(trip);
  });

  it('REQ-46-1: a place named 101 characters gives the first 100 of them, and one named 100 characters keeps them all', async () => {
    const name101 = `${'b'.repeat(100)}c`;
    getPlace.mockResolvedValueOnce({ ...longPlace(1), name: name101 });
    getPlace.mockResolvedValueOnce(longPlace(100));

    const cut = await service.create(G1, {
      destinationPlaceId: 'fake-ten-dai',
      dayCount: 3,
    });
    const whole = await service.create(G1, {
      destinationPlaceId: 'fake-ten-dai',
      dayCount: 3,
    });

    expect(cut.name).toBe('b'.repeat(100));
    expect(cut.destination.name).toBe(name101);
    expect(whole.name).toBe('a'.repeat(100));
    expect(whole.destination.name).toBe('a'.repeat(100));
  });

  it('REQ-46-1: a name in the body is kept as it is for a place named 120 characters "a"', async () => {
    getPlace.mockResolvedValue(longPlace(120));

    const trip = await service.create(G1, {
      destinationPlaceId: 'fake-ten-dai',
      name: 'Đà Nẵng',
      dayCount: 3,
    });

    expect(trip.name).toBe('Đà Nẵng');
    expect(trip.destination.name).toBe('a'.repeat(120));
  });
});

describe('REQ-46-3 TripsService.list and get', () => {
  it('REQ-46-3: G1 who created "Huế" and then "Đà Lạt" gets 2 trips, "Đà Lạt" first', async () => {
    const hue = await createTrip(G1, 'Huế', { at: T0 });
    const daLat = await createTrip(G1, 'Đà Lạt', { at: T1 });

    await expect(service.list(G1)).resolves.toEqual({ trips: [daLat, hue] });
  });

  it('REQ-46-3: G1 who has created no trip gets { trips: [] }', async () => {
    await expect(service.list(G1)).resolves.toEqual({ trips: [] });
  });

  it('REQ-46-3: the trip "Phú Quốc" of G2 is not listed for G1, who gets 1 trip, "Huế"', async () => {
    const phuQuoc = await createTrip(G2, 'Phú Quốc');
    const hue = await createTrip(G1, 'Huế', { at: T1 });

    await expect(service.list(G1)).resolves.toEqual({ trips: [hue] });
    await expect(service.list(G2)).resolves.toEqual({ trips: [phuQuoc] });
  });

  it('REQ-46-3: the owner gets its trip by id', async () => {
    const hue = await createTrip(G1, 'Huế', { startDate: '2027-01-15' });

    await expect(service.get(G1, hue.id)).resolves.toEqual({
      id: hue.id,
      name: 'Huế',
      destination: CAU_RONG_DESTINATION,
      dayCount: 2,
      startDate: '2027-01-15',
      createdAt: T0_TEXT,
      updatedAt: T0_TEXT,
    });
  });

  it('REQ-46-3: G1 asking for the trip of G2 gets 404 RESOURCE_NOT_FOUND "Resource not found"', async () => {
    const phuQuoc = await createTrip(G2, 'Phú Quốc');

    const error = await failureOf(() => service.get(G1, phuQuoc.id));

    expectHttpError(error, RESOURCE_NOT_FOUND);
  });

  it('REQ-46-3: the id 3f2b8c1e-5d4a-4e6f-9a7b-1c2d3e4f5a6b, which no trip has, is 404 RESOURCE_NOT_FOUND', async () => {
    await createTrip(G1, 'Huế');

    const error = await failureOf(() => service.get(G1, UNKNOWN_ID));

    expectHttpError(error, RESOURCE_NOT_FOUND);
  });

  it.each([
    ['abc'],
    [''],
    ['3f2b8c1e-5d4a-4e6f-9a7b-1c2d3e4f5a6'],
    ["' OR 1=1 --"],
  ])(
    'REQ-46-3: the malformed id "%s" is 404 RESOURCE_NOT_FOUND and never reaches the repository',
    async (tripId) => {
      await createTrip(G1, 'Huế');
      const findById = vi.spyOn(repository, 'findById');

      const error = await failureOf(() => service.get(G1, tripId));

      expectHttpError(error, RESOURCE_NOT_FOUND);
      expect(findById).not.toHaveBeenCalled();
    },
  );

  it('REQ-46-3: reading trips never calls the map provider', async () => {
    const hue = await createTrip(G1, 'Huế');
    getPlace.mockClear();

    await service.list(G1);
    await service.get(G1, hue.id);

    expect(getPlace).not.toHaveBeenCalled();
  });
});

describe('REQ-46-4 TripsService.update', () => {
  it('REQ-46-4: { name: "Huế mùa xuân" } renames only: dayCount 2, startDate 2027-01-15, destination and createdAt unchanged', async () => {
    const hue = await createTrip(G1, 'Huế', { startDate: '2027-01-15' });
    clock.now = T2;

    const updated = await service.update(G1, hue.id, { name: 'Huế mùa xuân' });

    expect(updated).toEqual({
      id: hue.id,
      name: 'Huế mùa xuân',
      destination: CAU_RONG_DESTINATION,
      dayCount: 2,
      startDate: '2027-01-15',
      createdAt: T0_TEXT,
      updatedAt: T2_TEXT,
    });
    expect(Date.parse(updated.updatedAt)).toBeGreaterThanOrEqual(
      Date.parse(updated.createdAt),
    );
    await expect(service.get(G1, hue.id)).resolves.toEqual(updated);
  });

  it('REQ-46-4: { dayCount: 5 } on a trip of 2 days answers dayCount 5 and the same name', async () => {
    const hue = await createTrip(G1, 'Huế');

    const updated = await service.update(G1, hue.id, { dayCount: 5 });

    expect(updated).toEqual({ ...hue, dayCount: 5 });
    await expect(service.get(G1, hue.id)).resolves.toEqual(updated);
  });

  it('REQ-46-4: { startDate: null } clears the start date 2027-01-15', async () => {
    const hue = await createTrip(G1, 'Huế', { startDate: '2027-01-15' });

    const updated = await service.update(G1, hue.id, { startDate: null });

    expect(updated).toEqual({ ...hue, startDate: null });
    await expect(service.get(G1, hue.id)).resolves.toEqual(updated);
  });

  it('REQ-46-4: { startDate: "2027-01-15" } sets the start date and keeps name and dayCount', async () => {
    const hue = await createTrip(G1, 'Huế');

    const updated = await service.update(G1, hue.id, {
      startDate: '2027-01-15',
    });

    expect(updated).toEqual({ ...hue, startDate: '2027-01-15' });
  });

  it('REQ-46-4: the name "  Huế mùa xuân  " is stored trimmed', async () => {
    const hue = await createTrip(G1, 'Huế');

    const updated = await service.update(G1, hue.id, {
      name: '  Huế mùa xuân  ',
    });

    expect(updated.name).toBe('Huế mùa xuân');
    expect((await repository.findById(hue.id))?.name).toBe('Huế mùa xuân');
  });

  it('REQ-46-4: a destination in the body changes nothing of the destination, and the map provider receives 0 calls', async () => {
    const hue = await createTrip(G1, 'Huế');
    getPlace.mockClear();

    const updated = await service.update(G1, hue.id, {
      dayCount: 3,
      destinationPlaceId: 'fake-ho-xuan-huong',
      destination: { name: 'Hồ Xuân Hương' },
    });

    expect(updated).toEqual({ ...hue, dayCount: 3 });
    expect((await repository.findById(hue.id))?.destinationRefId).toBe(
      'fake-cau-rong',
    );
    expect(getPlace).not.toHaveBeenCalled();
  });

  it('REQ-46-4: G2 renaming the trip "Huế" of G1 to "Của tôi" gets 404 RESOURCE_NOT_FOUND, and G1 still reads "Huế"', async () => {
    const hue = await createTrip(G1, 'Huế');
    clock.now = T2;

    const error = await failureOf(() =>
      service.update(G2, hue.id, { name: 'Của tôi' }),
    );

    expectHttpError(error, RESOURCE_NOT_FOUND);
    await expect(service.get(G1, hue.id)).resolves.toEqual(hue);
  });

  it.each([
    ['{}', {}],
    ['{ dayCount: 31 }', { dayCount: 31 }],
    ['a body that is not an object', 'Của tôi'],
    ['null', null],
  ])(
    'REQ-46-4: ownership is checked before the body: G2 sending %s to the trip of G1 gets 404, not 400',
    async (_label, body) => {
      const hue = await createTrip(G1, 'Huế');

      const error = await failureOf(() => service.update(G2, hue.id, body));

      expectHttpError(error, RESOURCE_NOT_FOUND);
      await expect(service.get(G1, hue.id)).resolves.toEqual(hue);
    },
  );

  it('REQ-46-4: an id no trip has is 404 RESOURCE_NOT_FOUND, with a valid body or with {}', async () => {
    await createTrip(G1, 'Huế');

    expectHttpError(
      await failureOf(() => service.update(G1, UNKNOWN_ID, { name: 'Huế' })),
      RESOURCE_NOT_FOUND,
    );
    expectHttpError(
      await failureOf(() => service.update(G1, UNKNOWN_ID, {})),
      RESOURCE_NOT_FOUND,
    );
  });

  it('REQ-46-4: the malformed id "abc" is 404 RESOURCE_NOT_FOUND and never reaches the repository', async () => {
    await createTrip(G1, 'Huế');
    const findById = vi.spyOn(repository, 'findById');
    const update = vi.spyOn(repository, 'update');

    const error = await failureOf(() =>
      service.update(G1, 'abc', { name: 'Huế mùa xuân' }),
    );

    expectHttpError(error, RESOURCE_NOT_FOUND);
    expect(findById).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });
});

describe('REQ-46-2 TripsService.update field validation', () => {
  it('REQ-46-2: the owner sending {} gets 400 and the trip is unchanged', async () => {
    const hue = await createTrip(G1, 'Huế');
    clock.now = T2;

    const error = await failureOf(() => service.update(G1, hue.id, {}));

    expectBadRequest(error);
    await expect(service.get(G1, hue.id)).resolves.toEqual(hue);
  });

  it('REQ-46-2: { name: "Lào Cai", dayCount: 31 } on the trip "Sa Pa" of 2 days gets 400, and the trip still reads "Sa Pa" and 2', async () => {
    const saPa = await createTrip(G1, 'Sa Pa', { dayCount: 2 });
    clock.now = T2;
    const update = vi.spyOn(repository, 'update');

    const error = await failureOf(() =>
      service.update(G1, saPa.id, { name: 'Lào Cai', dayCount: 31 }),
    );

    expectBadRequest(error);
    expect(update).not.toHaveBeenCalled();
    await expect(service.get(G1, saPa.id)).resolves.toEqual({
      id: saPa.id,
      name: 'Sa Pa',
      destination: CAU_RONG_DESTINATION,
      dayCount: 2,
      startDate: null,
      createdAt: T0_TEXT,
      updatedAt: T0_TEXT,
    });
  });

  it.each([
    ['dayCount 0', { dayCount: 0 }],
    ['dayCount 31', { dayCount: 31 }],
    ['dayCount 2.5', { dayCount: 2.5 }],
    ['dayCount "3 ngày"', { dayCount: '3 ngày' }],
    ['a name of only spaces', { name: '   ' }],
    ['a name of 101 characters "a"', { name: 'a'.repeat(101) }],
    ['startDate 2027-02-30', { startDate: '2027-02-30' }],
    ['startDate 15/01/2027', { startDate: '15/01/2027' }],
    ['startDate 2027-1-5', { startDate: '2027-1-5' }],
    ['only a field that is not of a trip', { destinationPlaceId: 'fake-x' }],
    ['a body that is not an object', 'Huế'],
    ['null', null],
    ['no body', undefined],
  ])(
    'REQ-46-2: the owner sending %s gets 400, the trip is unchanged and the map provider receives 0 calls',
    async (_label, body) => {
      const hue = await createTrip(G1, 'Huế', { startDate: '2027-01-15' });
      getPlace.mockClear();
      clock.now = T2;

      const error = await failureOf(() => service.update(G1, hue.id, body));

      expectBadRequest(error);
      await expect(service.get(G1, hue.id)).resolves.toEqual(hue);
      expect(getPlace).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['dayCount 1', { dayCount: 1 }],
    ['dayCount 30', { dayCount: 30 }],
    ['a name of 1 character', { name: 'a' }],
    ['a name of 100 characters "a"', { name: 'a'.repeat(100) }],
    ['startDate 2028-02-29', { startDate: '2028-02-29' }],
  ])(
    'REQ-46-2: the owner sending %s is answered the changed trip',
    async (_label, body) => {
      const hue = await createTrip(G1, 'Huế');

      await expect(service.update(G1, hue.id, body)).resolves.toEqual({
        ...hue,
        ...body,
      });
    },
  );
});

// Review correction: a start date is from 2000-01-01 to 2100-12-31.
describe('REQ-46-2 TripsService.update start date range', () => {
  it.each([
    ['1999-12-31', { startDate: '1999-12-31' }],
    ['2101-01-01', { startDate: '2101-01-01' }],
    ['0000-01-01', { startDate: '0000-01-01' }],
    ['0001-01-01', { startDate: '0001-01-01' }],
    [
      '1999-12-31 with the name "Huế mùa xuân"',
      { name: 'Huế mùa xuân', startDate: '1999-12-31' },
    ],
  ])(
    'REQ-46-2: the owner sending startDate %s gets 400, the trip is unchanged and the map provider receives 0 calls',
    async (_label, body) => {
      const hue = await createTrip(G1, 'Huế', { startDate: '2027-01-15' });
      getPlace.mockClear();
      clock.now = T2;
      const update = vi.spyOn(repository, 'update');

      const error = await failureOf(() => service.update(G1, hue.id, body));

      expectBadRequest(error);
      expect(update).not.toHaveBeenCalled();
      await expect(service.get(G1, hue.id)).resolves.toEqual(hue);
      expect(getPlace).not.toHaveBeenCalled();
    },
  );

  it.each([['2000-01-01'], ['2100-12-31']])(
    'REQ-46-2: the owner sending startDate %s is answered the trip with that date',
    async (startDate) => {
      const hue = await createTrip(G1, 'Huế');

      await expect(service.update(G1, hue.id, { startDate })).resolves.toEqual({
        ...hue,
        startDate,
      });
    },
  );
});

describe('REQ-46-5 TripsService.remove', () => {
  it('REQ-46-5: G1 deleting "Huế" resolves with nothing; "Huế" is then 404 and the list holds 1 trip, "Đà Lạt"', async () => {
    const hue = await createTrip(G1, 'Huế', { at: T0 });
    const daLat = await createTrip(G1, 'Đà Lạt', { at: T1 });

    await expect(service.remove(G1, hue.id)).resolves.toBeUndefined();

    expectHttpError(
      await failureOf(() => service.get(G1, hue.id)),
      RESOURCE_NOT_FOUND,
    );
    await expect(service.list(G1)).resolves.toEqual({ trips: [daLat] });
  });

  it('REQ-46-5: deleting a trip a second time is 404 RESOURCE_NOT_FOUND', async () => {
    const hue = await createTrip(G1, 'Huế');
    await service.remove(G1, hue.id);

    const error = await failureOf(() => service.remove(G1, hue.id));

    expectHttpError(error, RESOURCE_NOT_FOUND);
  });

  it('REQ-46-5: G2 deleting the trip "Huế" of G1 gets 404 RESOURCE_NOT_FOUND, and G1 still gets the trip', async () => {
    const hue = await createTrip(G1, 'Huế');
    const remove = vi.spyOn(repository, 'delete');

    const error = await failureOf(() => service.remove(G2, hue.id));

    expectHttpError(error, RESOURCE_NOT_FOUND);
    expect(remove).not.toHaveBeenCalled();
    await expect(service.get(G1, hue.id)).resolves.toEqual(hue);
    expect(namesOf((await service.list(G1)).trips)).toEqual(['Huế']);
  });

  it('REQ-46-5: an id no trip has and the malformed id "abc" are both 404 RESOURCE_NOT_FOUND, and nothing is deleted', async () => {
    const hue = await createTrip(G1, 'Huế');

    expectHttpError(
      await failureOf(() => service.remove(G1, UNKNOWN_ID)),
      RESOURCE_NOT_FOUND,
    );
    expectHttpError(
      await failureOf(() => service.remove(G1, 'abc')),
      RESOURCE_NOT_FOUND,
    );
    await expect(service.list(G1)).resolves.toEqual({ trips: [hue] });
  });

  it('REQ-46-5: deleting never calls the map provider', async () => {
    const hue = await createTrip(G1, 'Huế');
    getPlace.mockClear();

    await service.remove(G1, hue.id);

    expect(getPlace).not.toHaveBeenCalled();
  });
});
