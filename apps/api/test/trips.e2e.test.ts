import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { GoogleIdentity } from '@travel/core';
import { sessions, trips, userRole, users, type Database } from '@travel/db';
import {
  TokenPairResponseSchema,
  TripListResponseSchema,
  TripSchema,
  type TokenPairResponse,
  type Trip,
} from '@travel/shared';
import { drizzle } from 'drizzle-orm/pglite';
import request from 'supertest';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type MockInstance,
} from 'vitest';
import { AppModule } from '../src/app.module';
import { CLOCK } from '../src/providers/clock/clock.interface';
import { DB_CONNECTION } from '../src/providers/db/db.module';
import {
  FakeGoogleIdTokenVerifier,
  fakeGoogleIdToken,
} from '../src/providers/google-identity/fake-google-id-token-verifier';
import { GOOGLE_ID_TOKEN_VERIFIER } from '../src/providers/google-identity/google-id-token-verifier.interface';
import { FakeMapProvider } from '../src/providers/map/fake-map.provider';
import { FAKE_PLACES } from '../src/providers/map/fake-places';
import {
  MAP_PROVIDER,
  MapProviderError,
  type MapProvider,
} from '../src/providers/map/map-provider.interface';
import { setupApp } from '../src/setup-app';

// OpenSpec change add-trips (PBI-46): the five trip endpoints through the
// whole app, on PostgreSQL (PGlite, with the auth and trips migrations: it has
// no PostGIS, which no table here needs). Nothing of auth or trips is
// replaced: the Drizzle user, session and trip repositories and the registered
// TripsTransfer run as in production (OWNED_RESOURCE_TRANSFERS is not
// overridden). Only the map provider (the fake one with its seed places, never
// VietMap), the Google verifier (the fake one) and the clock are test doubles.

const MIGRATIONS = join(
  dirname(createRequire(__filename).resolve('@travel/db/package.json')),
  'migrations',
);
const MIGRATION_FILES = ['0001_auth_users_sessions.sql', '0002_trips.sql'];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const UNKNOWN_ID = '3f2b8c1e-5d4a-4e6f-9a7b-1c2d3e4f5a6b';
const START = new Date('2026-01-01T10:00:00Z');
const START_TEXT = '2026-01-01T10:00:00.000Z';

const CAU_RONG_DESTINATION = {
  name: 'Cầu Rồng',
  address: 'Phường Hải Châu, Thành phố Đà Nẵng',
  location: { lat: 16.0611, lng: 108.2272 },
};
const HO_XUAN_HUONG_DESTINATION = {
  name: 'Hồ Xuân Hương',
  address: 'Phường Xuân Hương - Đà Lạt, Tỉnh Lâm Đồng',
  location: { lat: 11.9412, lng: 108.4449 },
};
/** What REQ-46-1 forbids in storage: the provider's data of fake-cau-rong. */
const CAU_RONG_PROVIDER_VALUES: unknown[] = [
  'Cầu Rồng',
  'Phường Hải Châu, Thành phố Đà Nẵng',
  16.0611,
  108.2272,
];
const RESOURCE_NOT_FOUND = {
  statusCode: 404,
  code: 'RESOURCE_NOT_FOUND',
  message: 'Resource not found',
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
const AN: GoogleIdentity = {
  sub: 'g-100',
  email: 'an@example.com',
  emailVerified: true,
  name: 'An Nguyen',
  picture: null,
};
const BINH: GoogleIdentity = { ...AN, sub: 'g-200', email: 'binh@example.com' };
const BA: GoogleIdentity = {
  ...AN,
  sub: 'g-300',
  email: 'ba@example.com',
  name: 'Ba Tran',
};

const unauthorized = (code: string) => ({
  statusCode: 401,
  code,
  message: expect.any(String),
});

/** What REQ-46-7 keeps of a trip when its owner changes. */
const kept = ({
  id,
  name,
  destination,
  dayCount,
  startDate,
  createdAt,
}: Trip) => ({ id, name, destination, dayCount, startDate, createdAt });

describe('trips API (e2e, PostgreSQL)', () => {
  let client: PGlite;
  let db: Database;
  let app: INestApplication;
  let clock: { now: Date };
  let fake: FakeMapProvider;
  let getPlaceCalls: MockInstance<MapProvider['getPlace']>;

  const http = () => request(app.getHttpServer());

  /** Moves the clock on, so two trips never share a creation instant. */
  const tick = (seconds = 1): void => {
    clock.now = new Date(clock.now.getTime() + seconds * 1000);
  };

  const startGuest = async (): Promise<TokenPairResponse> => {
    const response = await http().post('/auth/guest');
    expect(response.status).toBe(201);
    return TokenPairResponseSchema.parse(response.body);
  };

  const guestToken = async (): Promise<string> =>
    (await startGuest()).accessToken;

  const signIn = async (
    identity: GoogleIdentity,
    accessToken?: string,
  ): Promise<TokenPairResponse> => {
    const call = http().post('/auth/google');
    if (accessToken !== undefined) {
      call.set('Authorization', `Bearer ${accessToken}`);
    }
    const response = await call.send({ idToken: fakeGoogleIdToken(identity) });
    expect(response.status).toBe(200);
    return TokenPairResponseSchema.parse(response.body);
  };

  const postTrip = (token: string, body: unknown) =>
    http()
      .post('/trips')
      .set('Authorization', `Bearer ${token}`)
      .send(body as object);

  const getTrip = (token: string, tripId: string) =>
    http().get(`/trips/${tripId}`).set('Authorization', `Bearer ${token}`);

  const patchTrip = (token: string, tripId: string, body: unknown) =>
    http()
      .patch(`/trips/${tripId}`)
      .set('Authorization', `Bearer ${token}`)
      .send(body as object);

  const deleteTrip = (token: string, tripId: string) =>
    http().delete(`/trips/${tripId}`).set('Authorization', `Bearer ${token}`);

  const listTrips = (token: string) =>
    http().get('/trips').set('Authorization', `Bearer ${token}`);

  /** A trip to Cầu Rồng named `name`, created 1 second after the last one. */
  const createTrip = async (
    token: string,
    name: string,
    rest: { dayCount?: number; startDate?: string } = {},
  ): Promise<Trip> => {
    tick();
    const response = await postTrip(token, {
      destinationPlaceId: 'fake-cau-rong',
      name,
      dayCount: rest.dayCount ?? 2,
      ...(rest.startDate === undefined ? {} : { startDate: rest.startDate }),
    });
    expect(response.status).toBe(201);
    return TripSchema.parse(response.body);
  };

  /** The trips of `token`, after checking the answer is `200 { trips }`. */
  const tripsOf = async (token: string): Promise<Trip[]> => {
    const response = await listTrips(token);
    expect(response.status).toBe(200);
    return TripListResponseSchema.parse(response.body).trips;
  };

  const namesOf = (list: Trip[]): (string | null)[] =>
    list.map((trip) => trip.name);

  /** The place references the map provider was asked for, in call order. */
  const lookups = (): string[] =>
    getPlaceCalls.mock.calls.map(([placeId]) => placeId);

  /** Every row of every table of the `public` schema, as PostgreSQL holds it. */
  const everyStoredRow = async (): Promise<Record<string, unknown>[]> => {
    const tables = await client.query<{ tablename: string }>(
      "SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename",
    );
    const rows: Record<string, unknown>[] = [];
    for (const { tablename } of tables.rows) {
      const found = await client.query<Record<string, unknown>>(
        `SELECT * FROM "${tablename}"`,
      );
      rows.push(...found.rows);
    }
    return rows;
  };

  beforeAll(async () => {
    client = new PGlite();
    for (const file of MIGRATION_FILES) {
      const statements = readFileSync(join(MIGRATIONS, file), 'utf8')
        .split('--> statement-breakpoint')
        .map((statement) => statement.trim())
        .filter((statement) => statement.length > 0);
      for (const statement of statements) {
        await client.exec(statement);
      }
    }
    db = drizzle(client, {
      schema: { users, sessions, trips, userRole },
    }) as unknown as Database;
  });

  afterAll(async () => {
    await client.close();
  });

  beforeEach(async () => {
    await client.exec('TRUNCATE users CASCADE');
    clock = { now: START };
    fake = new FakeMapProvider(FAKE_PLACES);
    getPlaceCalls = vi.spyOn(fake, 'getPlace');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(DB_CONNECTION)
      .useValue({
        db,
        pool: { query: () => Promise.resolve({ rows: [] }), end: vi.fn() },
      })
      // Always the fakes: a developer's local config may name Google or VietMap.
      .overrideProvider(GOOGLE_ID_TOKEN_VERIFIER)
      .useValue(new FakeGoogleIdTokenVerifier())
      .overrideProvider(MAP_PROVIDER)
      .useValue(fake)
      .overrideProvider(CLOCK)
      .useValue(() => clock.now)
      .compile();
    app = moduleRef.createNestApplication({ logger: false });
    setupApp(app);
    await app.init();
  });

  afterEach(async () => {
    await app.close();
    vi.restoreAllMocks();
  });

  describe('REQ-46-1 create a trip', () => {
    it('REQ-46-1: guest G1 posting { destinationPlaceId: "fake-cau-rong", dayCount: 3 } gets 201 with name null and the destination "Cầu Rồng", and reads the same trip back', async () => {
      const g1 = await guestToken();

      const response = await postTrip(g1, {
        destinationPlaceId: 'fake-cau-rong',
        dayCount: 3,
      });

      expect(response.status).toBe(201);
      expect(response.body).toEqual({
        id: expect.stringMatching(UUID),
        name: null,
        destination: CAU_RONG_DESTINATION,
        dayCount: 3,
        startDate: null,
        createdAt: START_TEXT,
        updatedAt: START_TEXT,
      });
      expect(response.body.createdAt).toBe(response.body.updatedAt);
      expect(TripSchema.safeParse(response.body).success).toBe(true);
      expect(getPlaceCalls.mock.calls).toEqual([['fake-cau-rong']]);

      const read = await getTrip(g1, String(response.body.id));
      expect(read.status).toBe(200);
      expect(read.body).toEqual(response.body);
    });

    it('REQ-46-1: only the place reference is stored: the row in `trips` is owned by G1 and holds fake-cau-rong, a null name and no other column of the map provider', async () => {
      const g1 = await startGuest();

      const response = await postTrip(g1.accessToken, {
        destinationPlaceId: 'fake-cau-rong',
        dayCount: 3,
      });

      expect(response.status).toBe(201);
      const rows = await db.select().from(trips);
      expect(rows).toEqual([
        {
          id: response.body.id,
          ownerId: g1.user.id,
          name: null,
          destinationRefId: 'fake-cau-rong',
          dayCount: 3,
          startDate: null,
          createdAt: START,
          updatedAt: START,
        },
      ]);
      expect(Object.keys(rows[0] ?? {}).sort()).toEqual([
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

    it('REQ-46-1: the `trips` table has exactly the columns id, owner_id, name, destination_ref_id, day_count, start_date, created_at, updated_at', async () => {
      const columns = await client.query<{ column_name: string }>(
        "SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'trips' ORDER BY column_name",
      );

      expect(columns.rows.map((row) => row.column_name)).toEqual([
        'created_at',
        'day_count',
        'destination_ref_id',
        'id',
        'name',
        'owner_id',
        'start_date',
        'updated_at',
      ]);
    });

    it('REQ-46-1: after the post, read, list and rename of a trip to fake-cau-rong, nothing in storage holds "Cầu Rồng", "Phường Hải Châu, Thành phố Đà Nẵng", 16.0611 or 108.2272', async () => {
      const g1 = await guestToken();
      const response = await postTrip(g1, {
        destinationPlaceId: 'fake-cau-rong',
        dayCount: 3,
      });
      expect(response.status).toBe(201);
      const tripId = String(response.body.id);
      expect((await getTrip(g1, tripId)).status).toBe(200);
      expect((await listTrips(g1)).status).toBe(200);
      expect(
        (await patchTrip(g1, tripId, { name: 'Đà Nẵng 3 ngày' })).status,
      ).toBe(200);

      const stored = await everyStoredRow();
      const storedValues = stored.flatMap((row) => Object.values(row));

      // The trip itself is in storage, so the check looks at real rows.
      expect(storedValues).toContain('fake-cau-rong');
      expect(storedValues).toContain('Đà Nẵng 3 ngày');
      expect(
        storedValues.filter((value) =>
          CAU_RONG_PROVIDER_VALUES.includes(value),
        ),
      ).toEqual([]);
      const storedText = JSON.stringify(stored);
      expect(storedText).not.toContain('Cầu Rồng');
      expect(storedText).not.toContain('Phường Hải Châu');
      expect(storedText).not.toContain('16.0611');
      expect(storedText).not.toContain('108.2272');
    });

    it('REQ-46-1: the stored reference is the destinationPlaceId of the body, also when the map provider answers the place under another reference', async () => {
      const g1 = await guestToken();
      getPlaceCalls.mockResolvedValueOnce({
        placeId: 'fake-cau-rong-khac',
        ...CAU_RONG_DESTINATION,
      });

      const response = await postTrip(g1, {
        destinationPlaceId: 'fake-cau-rong',
        dayCount: 3,
      });

      expect(response.status).toBe(201);
      expect(response.body.destination).toEqual(CAU_RONG_DESTINATION);
      const rows = await db.select().from(trips);
      expect(rows.map((row) => row.destinationRefId)).toEqual([
        'fake-cau-rong',
      ]);
    });

    it('REQ-46-1: user U1 posting the name "  Đà Lạt mùa xuân  " for fake-ho-xuan-huong from 2027-01-15 gets 201 with the trimmed name', async () => {
      const u1 = await signIn(AN);

      const response = await postTrip(u1.accessToken, {
        destinationPlaceId: 'fake-ho-xuan-huong',
        name: '  Đà Lạt mùa xuân  ',
        dayCount: 2,
        startDate: '2027-01-15',
      });

      expect(response.status).toBe(201);
      expect(response.body).toEqual({
        id: expect.stringMatching(UUID),
        name: 'Đà Lạt mùa xuân',
        destination: HO_XUAN_HUONG_DESTINATION,
        dayCount: 2,
        startDate: '2027-01-15',
        createdAt: START_TEXT,
        updatedAt: START_TEXT,
      });
      expect(response.body.destination.name).toBe('Hồ Xuân Hương');
      const read = await getTrip(u1.accessToken, String(response.body.id));
      expect(read.status).toBe(200);
      expect(read.body).toEqual(response.body);
      const rows = await db.select().from(trips);
      expect(
        rows.map((row) => [row.name, row.destinationRefId, row.startDate]),
      ).toEqual([['Đà Lạt mùa xuân', 'fake-ho-xuan-huong', '2027-01-15']]);
    });

    it('REQ-46-1: the place fake-khong-co, which the map provider does not know, answers 404 PLACE_NOT_FOUND and G1 has no trip', async () => {
      const g1 = await guestToken();

      const response = await postTrip(g1, {
        destinationPlaceId: 'fake-khong-co',
        dayCount: 3,
      });
      const list = await listTrips(g1);

      expect(response.status).toBe(404);
      expect(response.body).toEqual(PLACE_NOT_FOUND);
      expect(getPlaceCalls.mock.calls).toEqual([['fake-khong-co']]);
      expect(list.status).toBe(200);
      expect(list.body).toEqual({ trips: [] });
      expect(await db.select().from(trips)).toEqual([]);
    });

    it('REQ-46-1: while the map provider fails, the post answers 502 MAP_PROVIDER_UNAVAILABLE and G1 has no trip', async () => {
      const g1 = await guestToken();
      getPlaceCalls.mockRejectedValueOnce(new MapProviderError());

      const response = await postTrip(g1, {
        destinationPlaceId: 'fake-cau-rong',
        dayCount: 3,
      });
      const list = await listTrips(g1);

      expect(response.status).toBe(502);
      expect(response.body).toEqual(UNAVAILABLE);
      expect(list.status).toBe(200);
      expect(list.body).toEqual({ trips: [] });
      expect(await db.select().from(trips)).toEqual([]);
    });
  });

  // Design decision "No default name": the name is the person's own text.
  describe('REQ-46-1 no default name', () => {
    it('REQ-46-1: guest G1 posting without a name for a place the map provider names 120 characters "a" gets 201 with name null and destination.name of 120 "a", and the row holds a null name', async () => {
      const g1 = await startGuest();
      const longPlace = {
        placeId: 'fake-ten-dai',
        name: 'a'.repeat(120),
        address: 'Phường Hải Châu, Thành phố Đà Nẵng',
        location: { lat: 16.0611, lng: 108.2272 },
      };
      getPlaceCalls.mockResolvedValue(longPlace);

      const response = await postTrip(g1.accessToken, {
        destinationPlaceId: 'fake-ten-dai',
        dayCount: 3,
      });

      expect(response.status).toBe(201);
      expect(response.body).toEqual({
        id: expect.stringMatching(UUID),
        name: null,
        destination: {
          name: 'a'.repeat(120),
          address: 'Phường Hải Châu, Thành phố Đà Nẵng',
          location: { lat: 16.0611, lng: 108.2272 },
        },
        dayCount: 3,
        startDate: null,
        createdAt: START_TEXT,
        updatedAt: START_TEXT,
      });
      expect(TripSchema.safeParse(response.body).success).toBe(true);
      expect(lookups()).toEqual(['fake-ten-dai']);
      const rows = await db.select().from(trips);
      expect(rows.map((row) => [row.name, row.destinationRefId])).toEqual([
        [null, 'fake-ten-dai'],
      ]);

      const read = await getTrip(g1.accessToken, String(response.body.id));
      expect(read.status).toBe(200);
      expect(read.body).toEqual(response.body);
    });

    it('REQ-46-1: an unnamed trip is listed with name null and can be named with a patch', async () => {
      const g1 = await guestToken();
      const response = await postTrip(g1, {
        destinationPlaceId: 'fake-cau-rong',
        dayCount: 3,
      });
      expect(response.status).toBe(201);
      const tripId = String(response.body.id);

      expect(namesOf(await tripsOf(g1))).toEqual([null]);
      const days = await patchTrip(g1, tripId, { dayCount: 4 });
      expect(days.status).toBe(200);
      expect([days.body.name, days.body.dayCount]).toEqual([null, 4]);
      const named = await patchTrip(g1, tripId, { name: 'Đà Nẵng 3 ngày' });
      expect(named.status).toBe(200);
      expect(named.body.name).toBe('Đà Nẵng 3 ngày');
      expect(namesOf(await tripsOf(g1))).toEqual(['Đà Nẵng 3 ngày']);
    });
  });

  // Review correction: a start date is from 2000-01-01 to 2100-12-31.
  describe('REQ-46-2 start date outside 2000 to 2100', () => {
    it.each([['1999-12-31'], ['2101-01-01'], ['0000-01-01'], ['0001-01-01']])(
      'REQ-46-2: a post with startDate "%s" answers 400, the map provider receives 0 calls and G1 has no trip',
      async (startDate) => {
        const g1 = await guestToken();

        const response = await postTrip(g1, {
          destinationPlaceId: 'fake-cau-rong',
          dayCount: 2,
          startDate,
        });
        const list = await listTrips(g1);

        expect(response.status).toBe(400);
        expect(response.body.statusCode).toBe(400);
        expect(getPlaceCalls.mock.calls).toEqual([]);
        expect(list.status).toBe(200);
        expect(list.body).toEqual({ trips: [] });
        expect(await db.select().from(trips)).toEqual([]);
      },
    );

    it('REQ-46-2: startDate "2000-01-01" and startDate "2100-12-31" answer 201 with those dates', async () => {
      const g1 = await guestToken();

      const first = await postTrip(g1, {
        destinationPlaceId: 'fake-cau-rong',
        dayCount: 2,
        startDate: '2000-01-01',
      });
      const last = await postTrip(g1, {
        destinationPlaceId: 'fake-cau-rong',
        dayCount: 2,
        startDate: '2100-12-31',
      });

      expect([first.status, last.status]).toEqual([201, 201]);
      expect([first.body.startDate, last.body.startDate]).toEqual([
        '2000-01-01',
        '2100-12-31',
      ]);
      const rows = await db.select().from(trips);
      expect(rows.map((row) => row.startDate).sort()).toEqual([
        '2000-01-01',
        '2100-12-31',
      ]);
    });

    it.each([['0000-01-01'], ['1999-12-31'], ['2101-01-01'], ['0001-01-01']])(
      'REQ-46-2: a patch with { startDate: "%s" } on its own trip answers 400, the trip is unchanged and the map provider receives 0 calls',
      async (startDate) => {
        const g1 = await guestToken();
        const hue = await createTrip(g1, 'Huế', { startDate: '2027-01-15' });
        getPlaceCalls.mockClear();
        tick();

        const response = await patchTrip(g1, hue.id, { startDate });
        // Counted before the read below, which looks the destination up.
        const lookupsOfThePatch = lookups();
        const read = await getTrip(g1, hue.id);

        expect(response.status).toBe(400);
        expect(response.body.statusCode).toBe(400);
        expect(lookupsOfThePatch).toEqual([]);
        expect(read.status).toBe(200);
        expect(read.body).toEqual(hue);
        const rows = await db.select().from(trips);
        expect(rows.map((row) => row.startDate)).toEqual(['2027-01-15']);
      },
    );

    it('REQ-46-2: a patch with { startDate: "2000-01-01" } and then { startDate: "2100-12-31" } answers 200 with those dates', async () => {
      const g1 = await guestToken();
      const hue = await createTrip(g1, 'Huế');
      tick();

      const first = await patchTrip(g1, hue.id, { startDate: '2000-01-01' });
      const last = await patchTrip(g1, hue.id, { startDate: '2100-12-31' });

      expect([first.status, last.status]).toEqual([200, 200]);
      expect([first.body.startDate, last.body.startDate]).toEqual([
        '2000-01-01',
        '2100-12-31',
      ]);
    });
  });

  describe('REQ-46-2 trip field validation', () => {
    it.each([
      ['dayCount 0', { destinationPlaceId: 'fake-cau-rong', dayCount: 0 }],
      ['dayCount 31', { destinationPlaceId: 'fake-cau-rong', dayCount: 31 }],
      ['dayCount 2.5', { destinationPlaceId: 'fake-cau-rong', dayCount: 2.5 }],
      [
        'dayCount "3 ngày"',
        { destinationPlaceId: 'fake-cau-rong', dayCount: '3 ngày' },
      ],
      [
        'a name of "   "',
        { destinationPlaceId: 'fake-cau-rong', dayCount: 2, name: '   ' },
      ],
      [
        'a name of 101 characters "a"',
        {
          destinationPlaceId: 'fake-cau-rong',
          dayCount: 2,
          name: 'a'.repeat(101),
        },
      ],
      [
        'startDate "2027-02-30"',
        {
          destinationPlaceId: 'fake-cau-rong',
          dayCount: 2,
          startDate: '2027-02-30',
        },
      ],
      [
        'startDate "15/01/2027"',
        {
          destinationPlaceId: 'fake-cau-rong',
          dayCount: 2,
          startDate: '15/01/2027',
        },
      ],
      [
        'startDate "2027-1-5"',
        {
          destinationPlaceId: 'fake-cau-rong',
          dayCount: 2,
          startDate: '2027-1-5',
        },
      ],
      ['destinationPlaceId ""', { destinationPlaceId: '', dayCount: 2 }],
      [
        'destinationPlaceId "cầu rồng"',
        { destinationPlaceId: 'cầu rồng', dayCount: 2 },
      ],
      [
        'a destinationPlaceId of 513 characters "a"',
        { destinationPlaceId: 'a'.repeat(513), dayCount: 2 },
      ],
      ['no dayCount', { destinationPlaceId: 'fake-cau-rong' }],
      ['no destinationPlaceId', { dayCount: 2 }],
    ])(
      'REQ-46-2: a post with %s answers 400, the map provider receives 0 calls and G1 has no trip',
      async (_label, body) => {
        const g1 = await guestToken();

        const response = await postTrip(g1, body);
        const list = await listTrips(g1);

        expect(response.status).toBe(400);
        expect(response.body.statusCode).toBe(400);
        expect(getPlaceCalls.mock.calls).toEqual([]);
        expect(list.status).toBe(200);
        expect(list.body).toEqual({ trips: [] });
      },
    );

    it('REQ-46-2: dayCount 1 and dayCount 30 answer 201', async () => {
      const g1 = await guestToken();

      const one = await postTrip(g1, {
        destinationPlaceId: 'fake-cau-rong',
        dayCount: 1,
      });
      const thirty = await postTrip(g1, {
        destinationPlaceId: 'fake-cau-rong',
        dayCount: 30,
      });

      expect([one.status, thirty.status]).toEqual([201, 201]);
      expect([one.body.dayCount, thirty.body.dayCount]).toEqual([1, 30]);
    });

    it('REQ-46-2: a name of 100 characters "a" answers 201 with that name', async () => {
      const response = await postTrip(await guestToken(), {
        destinationPlaceId: 'fake-cau-rong',
        dayCount: 2,
        name: 'a'.repeat(100),
      });

      expect(response.status).toBe(201);
      expect(response.body.name).toBe('a'.repeat(100));
    });

    it('REQ-46-2: startDate "2028-02-29" answers 201 with that date', async () => {
      const response = await postTrip(await guestToken(), {
        destinationPlaceId: 'fake-cau-rong',
        dayCount: 2,
        startDate: '2028-02-29',
      });

      expect(response.status).toBe(201);
      expect(response.body.startDate).toBe('2028-02-29');
    });

    it('REQ-46-2: a destinationPlaceId of 512 characters "a" is a place reference: 404 PLACE_NOT_FOUND after 1 provider call', async () => {
      const response = await postTrip(await guestToken(), {
        destinationPlaceId: 'a'.repeat(512),
        dayCount: 2,
      });

      expect(response.status).toBe(404);
      expect(response.body).toEqual(PLACE_NOT_FOUND);
      expect(getPlaceCalls.mock.calls).toEqual([['a'.repeat(512)]]);
    });

    it('REQ-46-2: a patch with {} on its own trip answers 400 and the trip is unchanged', async () => {
      const g1 = await guestToken();
      const hue = await createTrip(g1, 'Huế');
      tick();

      getPlaceCalls.mockClear();
      const response = await patchTrip(g1, hue.id, {});
      const lookupsOfThePatch = lookups();
      const read = await getTrip(g1, hue.id);

      expect(response.status).toBe(400);
      expect(response.body.statusCode).toBe(400);
      expect(lookupsOfThePatch).toEqual([]);
      expect(read.status).toBe(200);
      expect(read.body).toEqual(hue);
    });

    it('REQ-46-2: a patch with { name: "Lào Cai", dayCount: 31 } on the trip "Sa Pa" of 2 days answers 400, and the trip still reads "Sa Pa" and 2', async () => {
      const g1 = await guestToken();
      const saPa = await createTrip(g1, 'Sa Pa', { dayCount: 2 });
      tick();

      getPlaceCalls.mockClear();
      const response = await patchTrip(g1, saPa.id, {
        name: 'Lào Cai',
        dayCount: 31,
      });
      // The refused patch looks nothing up; the read after it does, once.
      const lookupsOfThePatch = lookups();
      const read = await getTrip(g1, saPa.id);

      expect(response.status).toBe(400);
      expect(lookupsOfThePatch).toEqual([]);
      expect(read.status).toBe(200);
      expect(read.body).toEqual(saPa);
      expect([read.body.name, read.body.dayCount]).toEqual(['Sa Pa', 2]);
      expect(lookups()).toEqual(['fake-cau-rong']);
      const rows = await db.select().from(trips);
      expect(rows.map((row) => [row.name, row.dayCount])).toEqual([
        ['Sa Pa', 2],
      ]);
    });

    it.each([
      ['dayCount 0', { dayCount: 0 }],
      ['dayCount 2.5', { dayCount: 2.5 }],
      ['a name of "   "', { name: '   ' }],
      ['a name of 101 characters "a"', { name: 'a'.repeat(101) }],
      ['startDate "2027-02-30"', { startDate: '2027-02-30' }],
    ])(
      'REQ-46-2: a patch with %s answers 400 and the trip is unchanged',
      async (_label, body) => {
        const g1 = await guestToken();
        const hue = await createTrip(g1, 'Huế', { startDate: '2027-01-15' });
        tick();

        const response = await patchTrip(g1, hue.id, body);
        const read = await getTrip(g1, hue.id);

        expect(response.status).toBe(400);
        expect(read.status).toBe(200);
        expect(read.body).toEqual(hue);
      },
    );
  });

  describe('REQ-46-3 read own trips', () => {
    it('REQ-46-3: G1 who created "Huế" and then "Đà Lạt" gets 200 with 2 trips, "Đà Lạt" first and "Huế" second', async () => {
      const g1 = await guestToken();
      const hue = await createTrip(g1, 'Huế');
      const daLat = await createTrip(g1, 'Đà Lạt');

      const response = await listTrips(g1);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ trips: [daLat, hue] });
    });

    it('REQ-46-3: renaming the older trip does not move it in the list', async () => {
      const g1 = await guestToken();
      const hue = await createTrip(g1, 'Huế');
      await createTrip(g1, 'Đà Lạt');
      tick();
      const renamed = await patchTrip(g1, hue.id, { name: 'Huế mùa xuân' });
      expect(renamed.status).toBe(200);

      expect(namesOf(await tripsOf(g1))).toEqual(['Đà Lạt', 'Huế mùa xuân']);
    });

    it('REQ-46-3: trips created at the same instant are listed by id', async () => {
      const g1 = await guestToken();
      const created: Trip[] = [];
      for (const name of ['A', 'B', 'C', 'D']) {
        const response = await postTrip(g1, {
          destinationPlaceId: 'fake-cau-rong',
          name,
          dayCount: 2,
        });
        expect(response.status).toBe(201);
        created.push(TripSchema.parse(response.body));
      }
      const byId = [...created].sort((a, b) => (a.id < b.id ? -1 : 1));

      expect(await tripsOf(g1)).toEqual(byId);
    });

    it('REQ-46-3: G1, who has created no trip, gets 200 with { trips: [] }', async () => {
      const response = await listTrips(await guestToken());

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ trips: [] });
    });

    it('REQ-46-3: the trip "Phú Quốc" of G2 is not listed for G1, whose list holds 1 trip, "Huế"', async () => {
      const g1 = await guestToken();
      const g2 = await guestToken();
      const phuQuoc = await createTrip(g2, 'Phú Quốc');
      const hue = await createTrip(g1, 'Huế');

      const response = await listTrips(g1);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ trips: [hue] });
      expect(await tripsOf(g2)).toEqual([phuQuoc]);
    });

    it('REQ-46-3: G1 asking for the trip of G2 gets 404 { statusCode: 404, code: "RESOURCE_NOT_FOUND", message: "Resource not found" }', async () => {
      const g1 = await guestToken();
      const g2 = await guestToken();
      const phuQuoc = await createTrip(g2, 'Phú Quốc');

      const response = await getTrip(g1, phuQuoc.id);

      expect(response.status).toBe(404);
      expect(response.body).toEqual(RESOURCE_NOT_FOUND);
      expect(response.text).not.toContain('Phú Quốc');
    });

    it('REQ-46-3: the id 3f2b8c1e-5d4a-4e6f-9a7b-1c2d3e4f5a6b, which no trip has, and the id "abc" both answer 404 RESOURCE_NOT_FOUND', async () => {
      const g1 = await guestToken();

      const unknown = await getTrip(g1, UNKNOWN_ID);
      const malformed = await getTrip(g1, 'abc');

      expect(unknown.status).toBe(404);
      expect(unknown.body).toEqual(RESOURCE_NOT_FOUND);
      expect(malformed.status).toBe(404);
      expect(malformed.body).toEqual(unknown.body);
    });

    it('REQ-46-3: a user signed in with Google reads its own trip', async () => {
      const u1 = await signIn(AN);
      const hue = await createTrip(u1.accessToken, 'Huế');

      const response = await getTrip(u1.accessToken, hue.id);

      expect(response.status).toBe(200);
      expect(response.body).toEqual(hue);
    });
  });

  // The destination is never stored: each answer reads it from the map
  // provider with the stored place reference, one call per trip per answer.
  describe('REQ-46-3 the destination is read from the map provider', () => {
    it('REQ-46-3: GET /trips/:id and then GET /trips both hold the trip with destination.name "Cầu Rồng" and location { lat: 16.0611, lng: 108.2272 }, and the map provider received fake-cau-rong once for each answer', async () => {
      const g1 = await guestToken();
      const created = await postTrip(g1, {
        destinationPlaceId: 'fake-cau-rong',
        dayCount: 3,
      });
      expect(created.status).toBe(201);
      const tripId = String(created.body.id);
      getPlaceCalls.mockClear();

      const read = await getTrip(g1, tripId);
      const lookupsOfTheRead = lookups();
      getPlaceCalls.mockClear();
      const list = await listTrips(g1);
      const lookupsOfTheList = lookups();

      const expected = {
        id: tripId,
        name: null,
        destination: CAU_RONG_DESTINATION,
        dayCount: 3,
        startDate: null,
        createdAt: START_TEXT,
        updatedAt: START_TEXT,
      };
      expect(read.status).toBe(200);
      expect(read.body).toEqual(expected);
      expect(read.body.destination.name).toBe('Cầu Rồng');
      expect(read.body.destination.location).toEqual({
        lat: 16.0611,
        lng: 108.2272,
      });
      expect(lookupsOfTheRead).toEqual(['fake-cau-rong']);
      expect(list.status).toBe(200);
      expect(list.body).toEqual({ trips: [expected] });
      expect(lookupsOfTheList).toEqual(['fake-cau-rong']);
      expect(TripSchema.safeParse(read.body).success).toBe(true);
    });

    it('REQ-46-3: a list of 2 trips, to fake-cau-rong and to fake-ho-xuan-huong, asks the map provider once per trip and answers each with its own destination', async () => {
      const g1 = await guestToken();
      const hue = await createTrip(g1, 'Huế');
      tick();
      const second = await postTrip(g1, {
        destinationPlaceId: 'fake-ho-xuan-huong',
        name: 'Đà Lạt',
        dayCount: 2,
      });
      expect(second.status).toBe(201);
      getPlaceCalls.mockClear();

      const list = await listTrips(g1);

      expect(list.status).toBe(200);
      expect(list.body).toEqual({
        trips: [
          { ...second.body, destination: HO_XUAN_HUONG_DESTINATION },
          { ...hue, destination: CAU_RONG_DESTINATION },
        ],
      });
      expect(lookups().sort()).toEqual(['fake-cau-rong', 'fake-ho-xuan-huong']);
    });

    it('REQ-46-3: 2 trips to fake-cau-rong are 2 calls in one list, and the trip of G2 is not looked up for G1', async () => {
      const g1 = await guestToken();
      const g2 = await guestToken();
      await createTrip(g1, 'Huế');
      await createTrip(g1, 'Đà Lạt');
      const ofG2 = await postTrip(g2, {
        destinationPlaceId: 'fake-ho-xuan-huong',
        name: 'Phú Quốc',
        dayCount: 2,
      });
      expect(ofG2.status).toBe(201);
      getPlaceCalls.mockClear();

      const list = await tripsOf(g1);

      expect(list.map((trip) => trip.destination)).toEqual([
        CAU_RONG_DESTINATION,
        CAU_RONG_DESTINATION,
      ]);
      expect(lookups()).toEqual(['fake-cau-rong', 'fake-cau-rong']);
    });

    it('REQ-46-3: an empty list makes 0 calls to the map provider', async () => {
      const response = await listTrips(await guestToken());

      expect(response.body).toEqual({ trips: [] });
      expect(lookups()).toEqual([]);
    });

    it('REQ-46-3: a 404 answer (the trip of G2, an id no trip has, the id "abc") makes 0 calls to the map provider', async () => {
      const g1 = await guestToken();
      const g2 = await guestToken();
      const phuQuoc = await createTrip(g2, 'Phú Quốc');
      getPlaceCalls.mockClear();

      const responses = [
        await getTrip(g1, phuQuoc.id),
        await getTrip(g1, UNKNOWN_ID),
        await getTrip(g1, 'abc'),
        await patchTrip(g1, phuQuoc.id, { name: 'Của tôi' }),
        await patchTrip(g1, UNKNOWN_ID, { name: 'Của tôi' }),
        await deleteTrip(g1, phuQuoc.id),
      ];

      expect(responses.map((response) => response.status)).toEqual([
        404, 404, 404, 404, 404, 404,
      ]);
      expect(lookups()).toEqual([]);
    });
  });

  describe('REQ-46-3 reading while the map provider cannot return the destination', () => {
    it('REQ-46-3: while the map provider fails, GET /trips/:id and GET /trips answer 200 with the trip "Huế" of 2 days and destination null', async () => {
      const g1 = await guestToken();
      const hue = await createTrip(g1, 'Huế', { dayCount: 2 });
      getPlaceCalls.mockClear();
      getPlaceCalls.mockRejectedValue(new MapProviderError());
      const expected = {
        id: hue.id,
        name: 'Huế',
        destination: null,
        dayCount: 2,
        startDate: null,
        createdAt: hue.createdAt,
        updatedAt: hue.updatedAt,
      };

      const read = await getTrip(g1, hue.id);
      const lookupsOfTheRead = lookups();
      const list = await listTrips(g1);

      expect(read.status).toBe(200);
      expect(read.body).toEqual(expected);
      expect(lookupsOfTheRead).toEqual(['fake-cau-rong']);
      expect(list.status).toBe(200);
      expect(list.body).toEqual({ trips: [expected] });
      expect(lookups()).toEqual(['fake-cau-rong', 'fake-cau-rong']);
    });

    it('REQ-46-3: a trip whose stored place reference the map provider answers as unknown is answered 200 with destination null, on GET /trips/:id and on GET /trips', async () => {
      const g1 = await guestToken();
      const hue = await createTrip(g1, 'Huế');
      getPlaceCalls.mockClear();
      getPlaceCalls.mockResolvedValue(null);

      const read = await getTrip(g1, hue.id);
      const lookupsOfTheRead = lookups();
      const list = await listTrips(g1);

      expect(read.status).toBe(200);
      expect(read.body).toEqual({ ...hue, destination: null });
      expect(lookupsOfTheRead).toEqual(['fake-cau-rong']);
      expect(list.status).toBe(200);
      expect(list.body).toEqual({ trips: [{ ...hue, destination: null }] });
    });

    it('REQ-46-3: in a list of 2 trips, the one whose lookup fails has destination null and the other keeps "Cầu Rồng"', async () => {
      const g1 = await guestToken();
      const hue = await createTrip(g1, 'Huế');
      tick();
      const second = await postTrip(g1, {
        destinationPlaceId: 'fake-ho-xuan-huong',
        name: 'Đà Lạt',
        dayCount: 2,
      });
      expect(second.status).toBe(201);
      getPlaceCalls.mockClear();
      getPlaceCalls.mockImplementation((placeId) =>
        placeId === 'fake-ho-xuan-huong'
          ? Promise.reject(new MapProviderError())
          : Promise.resolve({ placeId, ...CAU_RONG_DESTINATION }),
      );

      const list = await listTrips(g1);

      expect(list.status).toBe(200);
      expect(list.body).toEqual({
        trips: [
          { ...second.body, destination: null },
          { ...hue, destination: CAU_RONG_DESTINATION },
        ],
      });
    });

    it('REQ-46-3: the destination comes back with the next answer once the map provider answers again, and the trip can be deleted while it fails', async () => {
      const g1 = await guestToken();
      const hue = await createTrip(g1, 'Huế');
      getPlaceCalls.mockRejectedValueOnce(new MapProviderError());

      const during = await getTrip(g1, hue.id);
      const after = await getTrip(g1, hue.id);
      getPlaceCalls.mockRejectedValue(new MapProviderError());
      const removed = await deleteTrip(g1, hue.id);

      expect([during.status, after.status]).toEqual([200, 200]);
      expect(during.body.destination).toBeNull();
      expect(after.body.destination).toEqual(CAU_RONG_DESTINATION);
      expect(removed.status).toBe(204);
    });
  });

  describe('REQ-46-4 change an own trip', () => {
    it('REQ-46-4: { name: "Huế mùa xuân" } on the trip "Huế" (2 days, from 2027-01-15) answers 200 with only the name changed', async () => {
      const g1 = await guestToken();
      const hue = await createTrip(g1, 'Huế', {
        dayCount: 2,
        startDate: '2027-01-15',
      });
      tick(60);

      const response = await patchTrip(g1, hue.id, { name: 'Huế mùa xuân' });

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        id: hue.id,
        name: 'Huế mùa xuân',
        destination: CAU_RONG_DESTINATION,
        dayCount: 2,
        startDate: '2027-01-15',
        createdAt: hue.createdAt,
        updatedAt: clock.now.toISOString(),
      });
      expect(Date.parse(response.body.updatedAt)).toBeGreaterThanOrEqual(
        Date.parse(response.body.createdAt),
      );
      expect(response.body.destination.name).toBe('Cầu Rồng');
      const read = await getTrip(g1, hue.id);
      expect(read.body).toEqual(response.body);
      // Only the name changed in storage.
      const rows = await db.select().from(trips);
      expect(rows.map((row) => [row.name, row.destinationRefId])).toEqual([
        ['Huế mùa xuân', 'fake-cau-rong'],
      ]);
    });

    it('REQ-46-4: the answer of a patch reads the destination from the map provider once, for fake-cau-rong', async () => {
      const g1 = await guestToken();
      const hue = await createTrip(g1, 'Huế');
      getPlaceCalls.mockClear();

      const response = await patchTrip(g1, hue.id, { dayCount: 5 });

      expect(response.status).toBe(200);
      expect(response.body.destination).toEqual(CAU_RONG_DESTINATION);
      expect(lookups()).toEqual(['fake-cau-rong']);
    });

    it('REQ-46-4: while the map provider fails, { name: "Huế mùa xuân" } answers 200 with the new name and destination null, and the name is stored', async () => {
      const g1 = await guestToken();
      const hue = await createTrip(g1, 'Huế', {
        dayCount: 2,
        startDate: '2027-01-15',
      });
      tick(60);
      getPlaceCalls.mockClear();
      getPlaceCalls.mockRejectedValueOnce(new MapProviderError());

      const response = await patchTrip(g1, hue.id, { name: 'Huế mùa xuân' });

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        id: hue.id,
        name: 'Huế mùa xuân',
        destination: null,
        dayCount: 2,
        startDate: '2027-01-15',
        createdAt: hue.createdAt,
        updatedAt: clock.now.toISOString(),
      });
      expect(lookups()).toEqual(['fake-cau-rong']);
      // The provider answers again: the next read has the destination.
      const read = await getTrip(g1, hue.id);
      expect(read.body).toEqual({
        ...response.body,
        destination: CAU_RONG_DESTINATION,
      });
    });

    it('REQ-46-4: a patch on a trip whose stored reference the map provider answers as unknown answers 200 with destination null', async () => {
      const g1 = await guestToken();
      const hue = await createTrip(g1, 'Huế');
      getPlaceCalls.mockResolvedValueOnce(null);

      const response = await patchTrip(g1, hue.id, { dayCount: 5 });

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ ...hue, destination: null, dayCount: 5 });
    });

    it('REQ-46-4: { dayCount: 5 } on a trip of 2 days answers 200 with dayCount 5 and the same name', async () => {
      const g1 = await guestToken();
      const hue = await createTrip(g1, 'Huế', { dayCount: 2 });

      const response = await patchTrip(g1, hue.id, { dayCount: 5 });

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ ...hue, dayCount: 5 });
      expect((await getTrip(g1, hue.id)).body).toEqual(response.body);
    });

    it('REQ-46-4: { startDate: null } on a trip from 2027-01-15 answers 200 with startDate null', async () => {
      const g1 = await guestToken();
      const hue = await createTrip(g1, 'Huế', { startDate: '2027-01-15' });

      const response = await patchTrip(g1, hue.id, { startDate: null });

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ ...hue, startDate: null });
      expect((await getTrip(g1, hue.id)).body).toEqual(response.body);
    });

    it('REQ-46-4: { startDate: "2027-01-15", dayCount: 30 } sets both and keeps the name', async () => {
      const g1 = await guestToken();
      const hue = await createTrip(g1, 'Huế');

      const response = await patchTrip(g1, hue.id, {
        startDate: '2027-01-15',
        dayCount: 30,
      });

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        ...hue,
        startDate: '2027-01-15',
        dayCount: 30,
      });
    });

    it('REQ-46-4: G2 patching the trip "Huế" of G1 with { name: "Của tôi" } gets 404 RESOURCE_NOT_FOUND, and G1 still reads "Huế"', async () => {
      const g1 = await guestToken();
      const g2 = await guestToken();
      const hue = await createTrip(g1, 'Huế');
      tick();

      const response = await patchTrip(g2, hue.id, { name: 'Của tôi' });
      const read = await getTrip(g1, hue.id);

      expect(response.status).toBe(404);
      expect(response.body).toEqual(RESOURCE_NOT_FOUND);
      expect(read.status).toBe(200);
      expect(read.body).toEqual(hue);
    });

    it('REQ-46-4: ownership is checked before the body: G2 patching the trip of G1 with {} or { dayCount: 31 } gets 404, not 400', async () => {
      const g1 = await guestToken();
      const g2 = await guestToken();
      const hue = await createTrip(g1, 'Huế');

      const empty = await patchTrip(g2, hue.id, {});
      const invalid = await patchTrip(g2, hue.id, { dayCount: 31 });

      expect(empty.status).toBe(404);
      expect(empty.body).toEqual(RESOURCE_NOT_FOUND);
      expect(invalid.status).toBe(404);
      expect(invalid.body).toEqual(RESOURCE_NOT_FOUND);
      expect((await getTrip(g1, hue.id)).body).toEqual(hue);
    });

    it('REQ-46-4: a patch on an id no trip has, or on the id "abc", answers 404 RESOURCE_NOT_FOUND', async () => {
      const g1 = await guestToken();
      await createTrip(g1, 'Huế');

      const unknown = await patchTrip(g1, UNKNOWN_ID, { name: 'Huế' });
      const malformed = await patchTrip(g1, 'abc', { name: 'Huế' });

      expect(unknown.status).toBe(404);
      expect(unknown.body).toEqual(RESOURCE_NOT_FOUND);
      expect(malformed.status).toBe(404);
      expect(malformed.body).toEqual(RESOURCE_NOT_FOUND);
      expect(namesOf(await tripsOf(g1))).toEqual(['Huế']);
    });
  });

  describe('REQ-46-5 delete an own trip', () => {
    it('REQ-46-5: G1 deleting "Huế" gets 204 with an empty body; "Huế" then answers 404 and the list holds 1 trip, "Đà Lạt"', async () => {
      const g1 = await guestToken();
      const hue = await createTrip(g1, 'Huế');
      const daLat = await createTrip(g1, 'Đà Lạt');

      const response = await deleteTrip(g1, hue.id);

      expect(response.status).toBe(204);
      expect(response.text).toBe('');
      const read = await getTrip(g1, hue.id);
      expect(read.status).toBe(404);
      expect(read.body).toEqual(RESOURCE_NOT_FOUND);
      expect(await tripsOf(g1)).toEqual([daLat]);
    });

    it('REQ-46-5: deleting a trip a second time answers 404 RESOURCE_NOT_FOUND', async () => {
      const g1 = await guestToken();
      const hue = await createTrip(g1, 'Huế');
      const first = await deleteTrip(g1, hue.id);
      expect(first.status).toBe(204);

      const second = await deleteTrip(g1, hue.id);

      expect(second.status).toBe(404);
      expect(second.body).toEqual(RESOURCE_NOT_FOUND);
    });

    it('REQ-46-5: G2 deleting the trip "Huế" of G1 gets 404 RESOURCE_NOT_FOUND, and G1 still gets 200 for it', async () => {
      const g1 = await guestToken();
      const g2 = await guestToken();
      const hue = await createTrip(g1, 'Huế');

      const response = await deleteTrip(g2, hue.id);
      const read = await getTrip(g1, hue.id);

      expect(response.status).toBe(404);
      expect(response.body).toEqual(RESOURCE_NOT_FOUND);
      expect(read.status).toBe(200);
      expect(read.body).toEqual(hue);
    });

    it('REQ-46-5: a delete on an id no trip has, or on the id "abc", answers 404 RESOURCE_NOT_FOUND and deletes nothing', async () => {
      const g1 = await guestToken();
      const hue = await createTrip(g1, 'Huế');

      const unknown = await deleteTrip(g1, UNKNOWN_ID);
      const malformed = await deleteTrip(g1, 'abc');

      expect(unknown.status).toBe(404);
      expect(unknown.body).toEqual(RESOURCE_NOT_FOUND);
      expect(malformed.status).toBe(404);
      expect(malformed.body).toEqual(RESOURCE_NOT_FOUND);
      expect(await tripsOf(g1)).toEqual([hue]);
    });
  });

  describe('REQ-46-6 trip endpoints need an access token', () => {
    it('REQ-46-6: GET /trips without an Authorization header answers 401 AUTH_REQUIRED, while the same call with a guest token answers 200', async () => {
      const g1 = await guestToken();

      const without = await http().get('/trips');
      const withToken = await listTrips(g1);

      expect(without.status).toBe(401);
      expect(without.body).toEqual(unauthorized('AUTH_REQUIRED'));
      expect(withToken.status).toBe(200);
      expect(withToken.body).toEqual({ trips: [] });
    });

    it('REQ-46-6: a post and a delete without an Authorization header answer 401 AUTH_REQUIRED, the map provider receives 0 calls and G1 still holds its trip', async () => {
      const g1 = await guestToken();
      const hue = await createTrip(g1, 'Huế');
      getPlaceCalls.mockClear();

      const post = await http()
        .post('/trips')
        .send({ destinationPlaceId: 'fake-cau-rong', dayCount: 2 });
      const remove = await http().delete(`/trips/${hue.id}`);

      expect(post.status).toBe(401);
      expect(post.body).toEqual(unauthorized('AUTH_REQUIRED'));
      expect(remove.status).toBe(401);
      expect(remove.body).toEqual(unauthorized('AUTH_REQUIRED'));
      expect(getPlaceCalls.mock.calls).toEqual([]);
      expect(await tripsOf(g1)).toEqual([hue]);
    });

    it('REQ-46-6: GET and PATCH /trips/:tripId without an Authorization header answer 401 AUTH_REQUIRED, and the trip is unchanged', async () => {
      const g1 = await guestToken();
      const hue = await createTrip(g1, 'Huế');

      getPlaceCalls.mockClear();

      const read = await http().get(`/trips/${hue.id}`);
      const list = await http().get('/trips');
      const patch = await http()
        .patch(`/trips/${hue.id}`)
        .send({ name: 'Của tôi' });

      expect(read.status).toBe(401);
      expect(read.body).toEqual(unauthorized('AUTH_REQUIRED'));
      expect(list.status).toBe(401);
      expect(patch.status).toBe(401);
      expect(patch.body).toEqual(unauthorized('AUTH_REQUIRED'));
      // REQ-46-6: a call without a token never reaches the map provider.
      expect(lookups()).toEqual([]);
      expect(await tripsOf(g1)).toEqual([hue]);
    });

    it('REQ-46-6: a token that is not ours answers 401 AUTH_TOKEN_INVALID on the five endpoints, with 0 provider calls and no trip changed', async () => {
      const g1 = await guestToken();
      const hue = await createTrip(g1, 'Huế');
      getPlaceCalls.mockClear();

      const responses = [
        await postTrip('not-a-jwt', {
          destinationPlaceId: 'fake-cau-rong',
          dayCount: 2,
        }),
        await listTrips('not-a-jwt'),
        await getTrip('not-a-jwt', hue.id),
        await patchTrip('not-a-jwt', hue.id, { name: 'Của tôi' }),
        await deleteTrip('not-a-jwt', hue.id),
      ];

      expect(responses.map((response) => response.status)).toEqual([
        401, 401, 401, 401, 401,
      ]);
      expect(responses.map((response) => response.body.code)).toEqual([
        'AUTH_TOKEN_INVALID',
        'AUTH_TOKEN_INVALID',
        'AUTH_TOKEN_INVALID',
        'AUTH_TOKEN_INVALID',
        'AUTH_TOKEN_INVALID',
      ]);
      expect(getPlaceCalls.mock.calls).toEqual([]);
      expect(await tripsOf(g1)).toEqual([hue]);
    });

    it('REQ-46-6: a token issued at 10:00:00 lists trips at 10:14:59 and answers 401 AUTH_TOKEN_EXPIRED at 10:15:01, 1 second after it expired', async () => {
      const g1 = await guestToken();

      clock.now = new Date('2026-01-01T10:14:59Z');
      const inside = await listTrips(g1);
      clock.now = new Date('2026-01-01T10:15:01Z');
      const outside = await listTrips(g1);

      expect(outside.status).toBe(401);
      expect(outside.body).toEqual(unauthorized('AUTH_TOKEN_EXPIRED'));
      expect(inside.status).toBe(200);
      expect(inside.body).toEqual({ trips: [] });
    });
  });

  describe('REQ-46-7 trips of a guest follow the sign-in', () => {
    it('REQ-46-7: guest G1 with the trip "Đà Nẵng 3 ngày" signing in to the new account g-200 still lists that trip, with the same id', async () => {
      const g1 = await startGuest();
      const t1 = await createTrip(g1.accessToken, 'Đà Nẵng 3 ngày', {
        dayCount: 3,
      });
      tick(60);

      const pair = await signIn(BINH, g1.accessToken);

      expect(pair.user.role).toBe('user');
      const list = await tripsOf(pair.accessToken);
      expect(list.map(kept)).toEqual([kept(t1)]);
      expect(
        list.map(({ id, name, dayCount }) => ({ id, name, dayCount })),
      ).toEqual([{ id: t1.id, name: 'Đà Nẵng 3 ngày', dayCount: 3 }]);
      // The destination follows too: it is read with the same place reference.
      expect(list.map((trip) => trip.destination)).toEqual([
        CAU_RONG_DESTINATION,
      ]);
    });

    it('REQ-46-7: guest G2 with "Đà Lạt" and "Sa Pa" signing in to g-100, whose user U1 owns "Huế", gives U1 the 3 trips with the ids unchanged', async () => {
      const u1 = await signIn(AN);
      const hue = await createTrip(u1.accessToken, 'Huế');
      const g2 = await startGuest();
      const t2 = await createTrip(g2.accessToken, 'Đà Lạt', {
        startDate: '2027-01-15',
      });
      const t3 = await createTrip(g2.accessToken, 'Sa Pa', { dayCount: 5 });
      tick(60);

      const pair = await signIn(AN, g2.accessToken);

      expect(pair.user).toEqual(u1.user);
      const list = await tripsOf(u1.accessToken);
      expect(list.map(kept)).toEqual([kept(t3), kept(t2), kept(hue)]);
      expect(list.map((trip) => trip.destination)).toEqual([
        CAU_RONG_DESTINATION,
        CAU_RONG_DESTINATION,
        CAU_RONG_DESTINATION,
      ]);
      expect(
        (await db.select().from(trips)).map((row) => row.destinationRefId),
      ).toEqual(['fake-cau-rong', 'fake-cau-rong', 'fake-cau-rong']);
      expect(await tripsOf(pair.accessToken)).toEqual(list);
      // The guest row is gone, and its trips did not go with it.
      expect((await db.select().from(trips)).map((row) => row.ownerId)).toEqual(
        [u1.user.id, u1.user.id, u1.user.id],
      );
      expect((await db.select().from(users)).map((row) => row.id)).toEqual([
        u1.user.id,
      ]);
    });

    it('REQ-46-7: the trips of another guest do not move when G2 signs in', async () => {
      const u1 = await signIn(AN);
      const g1 = await guestToken();
      const g2 = await startGuest();
      const phuQuoc = await createTrip(g1, 'Phú Quốc');
      const daLat = await createTrip(g2.accessToken, 'Đà Lạt');

      await signIn(AN, g2.accessToken);

      expect(await tripsOf(g1)).toEqual([phuQuoc]);
      expect((await tripsOf(u1.accessToken)).map(kept)).toEqual([kept(daLat)]);
    });

    it('REQ-46-7: user U1 with the trip "Huế" signing in to g-300, linked to user U3, gets a session with 0 trips, and U1 still owns "Huế"', async () => {
      const u1 = await signIn(AN);
      await signIn(BA);
      const hue = await createTrip(u1.accessToken, 'Huế');
      tick(60);

      const pair = await signIn(BA, u1.accessToken);

      expect(pair.user.id).not.toBe(u1.user.id);
      const asU3 = await listTrips(pair.accessToken);
      expect(asU3.status).toBe(200);
      expect(asU3.body).toEqual({ trips: [] });
      expect(await tripsOf(u1.accessToken)).toEqual([hue]);
    });

    it('REQ-46-7: a guest without trips signing in to g-100 signs in as before (200, user U1) and the trips of U1 are unchanged', async () => {
      const u1 = await signIn(AN);
      const hue = await createTrip(u1.accessToken, 'Huế');
      const g2 = await startGuest();

      const pair = await signIn(AN, g2.accessToken);

      expect(pair.user).toEqual(u1.user);
      expect(await tripsOf(pair.accessToken)).toEqual([hue]);
    });
  });
});
