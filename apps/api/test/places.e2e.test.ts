import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import type { GoogleIdentity } from '@travel/core';
import {
  PlaceAutocompleteResponseSchema,
  PlaceErrorResponseSchema,
  PlaceResponseSchema,
  TokenPairResponseSchema,
} from '@travel/shared';
import request from 'supertest';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type MockInstance,
} from 'vitest';
import { AppModule } from '../src/app.module';
import { validateEnv, type Env } from '../src/config/env.schema';
import { InMemorySessionRepository } from '../src/modules/auth/repositories/in-memory-session.repository';
import { InMemoryUserRepository } from '../src/modules/auth/repositories/in-memory-user.repository';
import { SESSION_REPOSITORY } from '../src/modules/auth/repositories/session.repository.interface';
import { USER_REPOSITORY } from '../src/modules/auth/repositories/user.repository.interface';
import { CLOCK } from '../src/providers/clock/clock.interface';
import { DB_CONNECTION } from '../src/providers/db/db.module';
import {
  FakeGoogleIdTokenVerifier,
  fakeGoogleIdToken,
} from '../src/providers/google-identity/fake-google-id-token-verifier';
import { GOOGLE_ID_TOKEN_VERIFIER } from '../src/providers/google-identity/google-id-token-verifier.interface';
import { FakeMapProvider } from '../src/providers/map/fake-map.provider';
import { FAKE_CITIES, FAKE_PLACES } from '../src/providers/map/fake-places';
import {
  MAP_PROVIDER,
  MapProviderError,
  type MapProvider,
} from '../src/providers/map/map-provider.interface';
import { VietmapMapProvider } from '../src/providers/map/vietmap-map.provider';
import { setupApp } from '../src/setup-app';

// OpenSpec change add-place-search (PBI-11): `GET /places/autocomplete` and
// `GET /places/:placeId` through the whole app. The map provider is the fake
// one with its seed places, a provider that fails, or the VietMap adapter on a
// stubbed `fetch`: VietMap is never called.

const KEY = 'test-services-key';
const QUOTA_TEXT = 'Your request is limited';
const VIETMAP_HOST = 'maps.vietmap.vn';
const DA_NANG = { lat: '16.0471', lng: '108.2208' };
const DA_NANG_CENTRE = { lat: 16.0471, lng: 108.2208 };
const CAU_RONG_REF = 'auto:RAkPcicm-Z3d_NQ';
/** Field names of VietMap answers (snake case, as VietMap sends them). */
const REF_ID = 'ref_id';
const ENTRY_POINTS = 'entry_points';

const CAU_RONG = {
  placeId: 'fake-cau-rong',
  name: 'Cầu Rồng',
  address: 'Phường Hải Châu, Thành phố Đà Nẵng',
  location: { lat: 16.0611, lng: 108.2272 },
};
const NOT_FOUND = {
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
  picture: 'https://lh3.googleusercontent.com/a/an.png',
};

/** The Place v4 answers of the spec scenarios (REQ-11-7). */
const VIETMAP_CAU_RONG = {
  display: 'Cầu Rồng,Phường Hải Châu,Thành Phố Đà Nẵng',
  name: 'Cầu Rồng',
  address: '',
  lat: 16.0611,
  lng: 108.2272,
};
const VIETMAP_STREET_ADDRESS = {
  display: '197 Đường Trần Phú,Phường Chợ Quán,Thành Phố Hồ Chí Minh',
  name: '',
  address: '197 Đường Trần Phú',
  lat: 10.759222947000069,
  lng: 106.67590269100003,
};
/** Shaped like an Autocomplete v4 answer (`display_type=1`). */
const VIETMAP_SUGGESTIONS = [
  {
    [REF_ID]: CAU_RONG_REF,
    distance: 1.5512,
    address: 'Phường Hải Châu,Thành Phố Đà Nẵng',
    name: 'Cầu Rồng',
    display: 'Cầu Rồng,Phường Hải Châu,Thành Phố Đà Nẵng',
    boundaries: [],
    categories: ['2003'],
    [ENTRY_POINTS]: [],
  },
  { [REF_ID]: '', name: 'No reference', address: 'B' },
  { [REF_ID]: 'auto:no-name', name: '', address: 'C' },
];

const jsonAnswer = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

const textAnswer = (body: string, status: number): Response =>
  new Response(body, { status, headers: { 'content-type': 'text/plain' } });

const stubbedFetch = (answer: () => Response | Promise<Response>) =>
  vi.fn<typeof fetch>(() => Promise.resolve(answer()));

type FetchStub = ReturnType<typeof stubbedFetch>;

/** What was asked of `fetch`: method, URL without query, sorted parameters. */
const describeFetchCalls = (fetchFn: FetchStub) =>
  fetchFn.mock.calls.map(([input, init]) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    const method = input instanceof Request ? input.method : init?.method;
    return {
      method: method ?? 'GET',
      url: `${url.origin}${url.pathname}`,
      parameters: [...url.searchParams.entries()].sort(([a], [b]) =>
        a.localeCompare(b),
      ),
    };
  });

const hostsOf = (fetchFn: FetchStub): string[] =>
  fetchFn.mock.calls.map(
    ([input]) =>
      new URL(input instanceof Request ? input.url : String(input)).hostname,
  );

interface AppOptions {
  /** Stands behind the MAP_PROVIDER port; default: the spied fake provider. */
  map?: MapProvider;
  /**
   * Replaces the ConfigService and leaves the map provider to
   * MapProviderModule, which picks it from this configuration (REQ-11-6).
   */
  config?: ConfigService<Env, true>;
}

describe('places API (e2e)', () => {
  let app: INestApplication;
  let clock: { now: Date };
  let fake: FakeMapProvider;
  let autocompleteCalls: MockInstance<MapProvider['autocompletePlaces']>;
  let getPlaceCalls: MockInstance<MapProvider['getPlace']>;

  const http = () => request(app.getHttpServer());

  const createApp = async (
    options: AppOptions = {},
  ): Promise<INestApplication> => {
    const sessions = new InMemorySessionRepository();
    const users = new InMemoryUserRepository(
      (id) => sessions.deleteAllForUser(id),
      (id, now) => void sessions.revokeAllForUser(id, now),
    );
    let builder = Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(DB_CONNECTION)
      .useValue({
        db: {},
        pool: { query: () => Promise.resolve({ rows: [] }), end: vi.fn() },
      })
      .overrideProvider(USER_REPOSITORY)
      .useValue(users)
      .overrideProvider(SESSION_REPOSITORY)
      .useValue(sessions)
      // Always the fake: a developer's local config may set GOOGLE_OAUTH_CLIENT_ID.
      .overrideProvider(GOOGLE_ID_TOKEN_VERIFIER)
      .useValue(new FakeGoogleIdTokenVerifier())
      .overrideProvider(CLOCK)
      .useValue(() => clock.now);
    if (options.config === undefined) {
      // Never the provider of a developer's local config.
      builder = builder
        .overrideProvider(MAP_PROVIDER)
        .useValue(options.map ?? fake);
    } else {
      builder = builder
        .overrideProvider(ConfigService)
        .useValue(options.config);
    }
    const moduleRef = await builder.compile();
    const created = moduleRef.createNestApplication({ logger: false });
    setupApp(created);
    await created.init();
    return created;
  };

  /** Restarts the app with another map provider or configuration. */
  const restartWith = async (options: AppOptions): Promise<void> => {
    await app.close();
    app = await createApp(options);
  };

  const restartWithVietmap = async (fetchFn: FetchStub): Promise<void> => {
    await restartWith({ map: new VietmapMapProvider(KEY, fetchFn) });
  };

  const guestToken = async (): Promise<string> => {
    const response = await http().post('/auth/guest');
    expect(response.status).toBe(201);
    return TokenPairResponseSchema.parse(response.body).accessToken;
  };

  const userToken = async (identity: GoogleIdentity): Promise<string> => {
    const response = await http()
      .post('/auth/google')
      .send({ idToken: fakeGoogleIdToken(identity) });
    expect(response.status).toBe(200);
    const pair = TokenPairResponseSchema.parse(response.body);
    expect(pair.user.role).toBe('user');
    return pair.accessToken;
  };

  const autocomplete = async (
    query: Record<string, string>,
    token?: string,
  ) => {
    const accessToken = token ?? (await guestToken());
    return http()
      .get('/places/autocomplete')
      .query(query)
      .set('Authorization', `Bearer ${accessToken}`);
  };

  const place = async (placeId: string, token?: string) => {
    const accessToken = token ?? (await guestToken());
    return http()
      .get(`/places/${placeId}`)
      .set('Authorization', `Bearer ${accessToken}`);
  };

  const providerCalls = () => ({
    autocompletePlaces: autocompleteCalls.mock.calls.length,
    getPlace: getPlaceCalls.mock.calls.length,
  });

  beforeEach(async () => {
    clock = { now: new Date('2026-01-01T00:00:00Z') };
    // As the api builds it (createMapProvider): places, and the fixed cities
    // of a city search (REQ-46-8).
    fake = new FakeMapProvider(FAKE_PLACES, FAKE_CITIES);
    autocompleteCalls = vi.spyOn(fake, 'autocompletePlaces');
    getPlaceCalls = vi.spyOn(fake, 'getPlace');
    app = await createApp();
  });

  afterEach(async () => {
    await app.close();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe('REQ-11-1 place suggestions while typing', () => {
    it('REQ-11-1: "cà phê Đà Lạt" near 11.9404, 108.4583 answers 200 with the one café, without a location', async () => {
      const response = await autocomplete({
        q: 'cà phê Đà Lạt',
        lat: '11.9404',
        lng: '108.4583',
      });

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        suggestions: [
          {
            placeId: 'fake-cafe-da-lat-mong-mo',
            name: 'Cà phê Đà Lạt Mộng Mơ',
            address: 'Phường Xuân Hương - Đà Lạt, Tỉnh Lâm Đồng',
          },
        ],
      });
      expect(response.body.suggestions[0]).not.toHaveProperty('location');
      expect(
        PlaceAutocompleteResponseSchema.safeParse(response.body).success,
      ).toBe(true);
    });

    it('REQ-11-1: "  CẦU RỒNG  " answers 200 with fake-cau-rong first (spaces and letter case ignored)', async () => {
      const response = await autocomplete({ q: '  CẦU RỒNG  ', ...DA_NANG });

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        suggestions: [
          {
            placeId: 'fake-cau-rong',
            name: 'Cầu Rồng',
            address: 'Phường Hải Châu, Thành phố Đà Nẵng',
          },
        ],
      });
    });

    it('REQ-11-1: "Đà Nẵng" (7 places) answers 200 with exactly the first 5 in the order of the provider', async () => {
      const response = await autocomplete({ q: 'Đà Nẵng', ...DA_NANG });

      expect(response.status).toBe(200);
      expect(
        PlaceAutocompleteResponseSchema.parse(response.body).suggestions.map(
          (suggestion) => suggestion.placeId,
        ),
      ).toEqual([
        'fake-bao-tang-da-nang',
        'fake-bao-tang-dieu-khac-cham-da-nang',
        'fake-bao-tang-my-thuat-da-nang',
        'fake-ga-da-nang',
        'fake-san-bay-quoc-te-da-nang',
      ]);
      expect(providerCalls()).toEqual({ autocompletePlaces: 1, getPlace: 0 });
    });

    it('REQ-11-1: "zzqx" answers 200 with `suggestions` []', async () => {
      const response = await autocomplete({ q: 'zzqx', ...DA_NANG });

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ suggestions: [] });
    });

    it('REQ-11-1: "autocomplete" is the search, not a place id', async () => {
      const response = await autocomplete({ q: 'cầu', ...DA_NANG });

      expect(response.status).toBe(200);
      expect(providerCalls()).toEqual({ autocompletePlaces: 1, getPlace: 0 });
    });
  });

  describe('REQ-11-2 place request validation', () => {
    it.each([
      ['a q of one character "a"', { q: 'a', ...DA_NANG }],
      ['a q of one character between spaces', { q: '  a  ', ...DA_NANG }],
      ['an empty q', { q: '', ...DA_NANG }],
      ['no q', DA_NANG],
      ['a q of 101 characters "a"', { q: 'a'.repeat(101), ...DA_NANG }],
      ['lat 90.0001', { q: 'cầu', lat: '90.0001', lng: '108.2208' }],
      ['lat -90.0001', { q: 'cầu', lat: '-90.0001', lng: '108.2208' }],
      ['lng -180.0001', { q: 'cầu', lat: '16.0471', lng: '-180.0001' }],
      ['lng 180.0001', { q: 'cầu', lat: '16.0471', lng: '180.0001' }],
      ['no lat', { q: 'cầu', lng: '108.2208' }],
      ['no lng', { q: 'cầu', lat: '16.0471' }],
      ['lat "abc"', { q: 'cầu', lat: 'abc', lng: '108.2208' }],
      ['the empty value lat=', { q: 'cầu', lat: '', lng: '108.2208' }],
      ['lng "abc"', { q: 'cầu', lat: '16.0471', lng: 'abc' }],
      ['the empty value lng=', { q: 'cầu', lat: '16.0471', lng: '' }],
    ])(
      'REQ-11-2: %s answers 400 and the map provider receives 0 calls',
      async (_label, query) => {
        const response = await autocomplete(query);

        expect(response.status).toBe(400);
        expect(response.body.statusCode).toBe(400);
        expect(providerCalls()).toEqual({ autocompletePlaces: 0, getPlace: 0 });
      },
    );

    it('REQ-11-2: "  ab  " answers 200 and the map provider receives the query "ab"', async () => {
      const response = await autocomplete({ q: '  ab  ', ...DA_NANG });

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ suggestions: [] });
      expect(autocompleteCalls.mock.calls).toEqual([
        [{ query: 'ab', near: DA_NANG_CENTRE }],
      ]);
    });

    it('REQ-11-2: a q of 101 characters answers 400, while a q of 100 characters answers 200', async () => {
      const token = await guestToken();

      const over = await autocomplete(
        { q: 'a'.repeat(101), ...DA_NANG },
        token,
      );
      const at = await autocomplete({ q: 'a'.repeat(100), ...DA_NANG }, token);

      expect(over.status).toBe(400);
      expect(at.status).toBe(200);
      expect(at.body).toEqual({ suggestions: [] });
      expect(autocompleteCalls.mock.calls).toEqual([
        [{ query: 'a'.repeat(100), near: DA_NANG_CENTRE }],
      ]);
    });

    it('REQ-11-2: lat 90.0001 or lng -180.0001 answers 400, while lat 90 with lng -180 answers 200', async () => {
      const token = await guestToken();

      const latOver = await autocomplete(
        { q: 'cầu', lat: '90.0001', lng: '-180' },
        token,
      );
      const lngOver = await autocomplete(
        { q: 'cầu', lat: '90', lng: '-180.0001' },
        token,
      );
      const atLimits = await autocomplete(
        { q: 'cầu', lat: '90', lng: '-180' },
        token,
      );

      expect([latOver.status, lngOver.status]).toEqual([400, 400]);
      expect(atLimits.status).toBe(200);
      expect(autocompleteCalls.mock.calls).toEqual([
        [{ query: 'cầu', near: { lat: 90, lng: -180 } }],
      ]);
    });

    it('REQ-11-2: lat -90 with lng 180 answers 200 too', async () => {
      const response = await autocomplete({ q: 'cầu', lat: '-90', lng: '180' });

      expect(response.status).toBe(200);
      expect(autocompleteCalls.mock.calls).toEqual([
        [{ query: 'cầu', near: { lat: -90, lng: 180 } }],
      ]);
    });

    it('REQ-11-2: the place id auto:RAkPcicm-Z3d_NQ is accepted: 404 PLACE_NOT_FOUND after 1 call with that id', async () => {
      const response = await place(CAU_RONG_REF);

      expect(response.status).toBe(404);
      expect(response.body).toEqual(NOT_FOUND);
      expect(getPlaceCalls.mock.calls).toEqual([['auto:RAkPcicm-Z3d_NQ']]);
    });

    it.each([
      ['"abc$def"', 'abc$def'],
      ['513 characters "a"', 'a'.repeat(513)],
      ['a dot', 'fake.cau-rong'],
      ['a space', 'fake%20cau-rong'],
    ])(
      'REQ-11-2: a place id with %s answers 400 and the map provider receives 0 calls',
      async (_label, placeId) => {
        const response = await place(placeId);

        expect(response.status).toBe(400);
        expect(response.body.statusCode).toBe(400);
        expect(providerCalls()).toEqual({ autocompletePlaces: 0, getPlace: 0 });
      },
    );

    it('REQ-11-2: a place id of 513 characters "a" answers 400, while 512 characters answer 404', async () => {
      const token = await guestToken();

      const over = await place('a'.repeat(513), token);
      const at = await place('a'.repeat(512), token);

      expect(over.status).toBe(400);
      expect(at.status).toBe(404);
      expect(at.body).toEqual(NOT_FOUND);
      expect(getPlaceCalls.mock.calls).toEqual([['a'.repeat(512)]]);
    });
  });

  describe('REQ-11-3 place details with coordinates', () => {
    it('REQ-11-3: GET /places/fake-cau-rong answers 200 with Cầu Rồng at 16.0611, 108.2272', async () => {
      const response = await place('fake-cau-rong');

      expect(response.status).toBe(200);
      expect(response.body).toEqual(CAU_RONG);
      expect(PlaceResponseSchema.safeParse(response.body).success).toBe(true);
      expect(getPlaceCalls.mock.calls).toEqual([['fake-cau-rong']]);
    });

    it('REQ-11-3: GET /places/fake-unknown-place answers 404 PLACE_NOT_FOUND "Place not found"', async () => {
      const response = await place('fake-unknown-place');

      expect(response.status).toBe(404);
      expect(response.body).toEqual(NOT_FOUND);
      expect(PlaceErrorResponseSchema.safeParse(response.body).success).toBe(
        true,
      );
    });
  });

  describe('REQ-11-4 map provider failure', () => {
    it('REQ-11-4: a provider that fails answers 502 MAP_PROVIDER_UNAVAILABLE on both endpoints', async () => {
      const failing = new FakeMapProvider(FAKE_PLACES);
      vi.spyOn(failing, 'autocompletePlaces').mockRejectedValue(
        new MapProviderError(),
      );
      vi.spyOn(failing, 'getPlace').mockRejectedValue(new MapProviderError());
      await restartWith({ map: failing });
      const token = await guestToken();

      const search = await autocomplete({ q: 'cầu', ...DA_NANG }, token);
      const details = await place('fake-cau-rong', token);

      expect(search.status).toBe(502);
      expect(search.body).toEqual(UNAVAILABLE);
      expect(details.status).toBe(502);
      expect(details.body).toEqual(UNAVAILABLE);
    });

    it('REQ-11-4: VietMap answering autocomplete with HTTP 500 is 502 { statusCode, code, message }', async () => {
      const fetchFn = stubbedFetch(() =>
        jsonAnswer({ error: 'Internal Server Error' }, 500),
      );
      await restartWithVietmap(fetchFn);

      const response = await autocomplete({ q: 'cầu', ...DA_NANG });

      expect(response.status).toBe(502);
      expect(response.body).toEqual(UNAVAILABLE);
      expect(fetchFn).toHaveBeenCalledTimes(1);
    });

    it('REQ-11-4: VietMap answering a place call with HTTP 423 "Your request is limited" is 502 without that text', async () => {
      const fetchFn = stubbedFetch(() => textAnswer(QUOTA_TEXT, 423));
      await restartWithVietmap(fetchFn);

      const response = await place(CAU_RONG_REF);

      expect(response.status).toBe(502);
      expect(response.body).toEqual(UNAVAILABLE);
      expect(response.text).not.toContain(QUOTA_TEXT);
      expect(response.text).not.toContain(KEY);
      expect(fetchFn).toHaveBeenCalledTimes(1);
    });

    it('REQ-11-4: VietMap refusing the key test-services-key (HTTP 401, empty body) is 502 without the key', async () => {
      const fetchFn = stubbedFetch(() => textAnswer('', 401));
      await restartWithVietmap(fetchFn);

      const response = await autocomplete({ q: 'cầu', ...DA_NANG });

      expect(response.status).toBe(502);
      expect(response.body).toEqual(UNAVAILABLE);
      expect(response.text).not.toContain(KEY);
      expect(JSON.stringify(response.headers)).not.toContain(KEY);
      expect(fetchFn).toHaveBeenCalledTimes(1);
    });

    it.each([
      ['a body that is not JSON', () => textAnswer('<html>ok</html>', 200)],
      [
        'JSON that is not an array',
        () => jsonAnswer({ data: VIETMAP_SUGGESTIONS }),
      ],
    ])(
      'REQ-11-4: VietMap answering autocomplete with HTTP 200 and %s is 502',
      async (_label, answer) => {
        const fetchFn = stubbedFetch(answer);
        await restartWithVietmap(fetchFn);

        const response = await autocomplete({ q: 'cầu', ...DA_NANG });

        expect(response.status).toBe(502);
        expect(response.body).toEqual(UNAVAILABLE);
        expect(response.text).not.toContain('html');
        expect(fetchFn).toHaveBeenCalledTimes(1);
      },
    );

    it('REQ-11-4: a call to VietMap that fails before any answer (DNS error) is 502 on both endpoints, without the key', async () => {
      const fetchFn = vi.fn<typeof fetch>(() =>
        Promise.reject(
          new TypeError('fetch failed', {
            cause: new Error(
              `getaddrinfo ENOTFOUND ${VIETMAP_HOST} (apikey=${KEY})`,
            ),
          }),
        ),
      );
      await restartWithVietmap(fetchFn);
      const token = await guestToken();

      const search = await autocomplete({ q: 'cầu', ...DA_NANG }, token);
      const details = await place(CAU_RONG_REF, token);

      expect(search.status).toBe(502);
      expect(search.body).toEqual(UNAVAILABLE);
      expect(details.status).toBe(502);
      expect(details.body).toEqual(UNAVAILABLE);
      expect(`${search.text}${details.text}`).not.toContain(KEY);
      expect(`${search.text}${details.text}`).not.toContain('ENOTFOUND');
      expect(fetchFn).toHaveBeenCalledTimes(2);
    });
  });

  describe('REQ-11-5 place endpoints need an access token', () => {
    it('REQ-11-5: autocomplete without an Authorization header answers 401 AUTH_REQUIRED and the map provider receives 0 calls, while the same call with a guest token answers 200', async () => {
      const token = await guestToken();

      const without = await http()
        .get('/places/autocomplete')
        .query({ q: 'cầu', ...DA_NANG });
      const callsWithoutToken = providerCalls();
      const withToken = await autocomplete({ q: 'cầu', ...DA_NANG }, token);

      expect(without.status).toBe(401);
      expect(without.body).toEqual({
        statusCode: 401,
        code: 'AUTH_REQUIRED',
        message: expect.any(String),
      });
      expect(callsWithoutToken).toEqual({ autocompletePlaces: 0, getPlace: 0 });
      expect(withToken.status).toBe(200);
      expect(providerCalls()).toEqual({ autocompletePlaces: 1, getPlace: 0 });
    });

    it('REQ-11-5: GET /places/fake-cau-rong without an Authorization header answers 401 AUTH_REQUIRED and the map provider receives 0 calls', async () => {
      const response = await http().get('/places/fake-cau-rong');

      expect(response.status).toBe(401);
      expect(response.body).toEqual({
        statusCode: 401,
        code: 'AUTH_REQUIRED',
        message: expect.any(String),
      });
      expect(providerCalls()).toEqual({ autocompletePlaces: 0, getPlace: 0 });
    });

    it('REQ-11-5: a token that is not ours answers 401 AUTH_TOKEN_INVALID on both endpoints, with 0 provider calls', async () => {
      const search = await autocomplete({ q: 'cầu', ...DA_NANG }, 'not-a-jwt');
      const details = await place('fake-cau-rong', 'not-a-jwt');

      expect([search.status, details.status]).toEqual([401, 401]);
      expect([search.body.code, details.body.code]).toEqual([
        'AUTH_TOKEN_INVALID',
        'AUTH_TOKEN_INVALID',
      ]);
      expect(providerCalls()).toEqual({ autocompletePlaces: 0, getPlace: 0 });
    });

    it('REQ-11-5: a token issued at 10:00:00 answers 200 for GET /places/fake-cau-rong at 10:14:59 and 401 AUTH_TOKEN_EXPIRED at 10:15:00', async () => {
      clock.now = new Date('2026-01-01T10:00:00Z');
      const token = await guestToken();

      clock.now = new Date('2026-01-01T10:14:59Z');
      const inside = await place('fake-cau-rong', token);
      const callsInside = getPlaceCalls.mock.calls.length;
      clock.now = new Date('2026-01-01T10:15:00Z');
      const outside = await place('fake-cau-rong', token);

      expect(outside.status).toBe(401);
      expect(outside.body).toEqual({
        statusCode: 401,
        code: 'AUTH_TOKEN_EXPIRED',
        message: expect.any(String),
      });
      expect(inside.status).toBe(200);
      expect(inside.body).toEqual(CAU_RONG);
      // The expired call did not reach the map provider.
      expect(getPlaceCalls.mock.calls.length).toBe(callsInside);
      expect(callsInside).toBe(1);
    });

    it('REQ-11-5: a guest and a user signed in with Google both get 200 for GET /places/fake-cau-rong', async () => {
      const guest = await guestToken();
      const user = await userToken(AN);

      const asGuest = await place('fake-cau-rong', guest);
      const asUser = await place('fake-cau-rong', user);

      expect([asGuest.status, asUser.status]).toEqual([200, 200]);
      expect(asGuest.body).toEqual(CAU_RONG);
      expect(asUser.body).toEqual(CAU_RONG);
    });

    it('REQ-11-5: a guest and a user signed in with Google both get 200 for autocomplete', async () => {
      const guest = await guestToken();
      const user = await userToken(AN);

      const asGuest = await autocomplete({ q: 'cầu rồng', ...DA_NANG }, guest);
      const asUser = await autocomplete({ q: 'cầu rồng', ...DA_NANG }, user);

      expect([asGuest.status, asUser.status]).toEqual([200, 200]);
      expect(asUser.body).toEqual(asGuest.body);
      expect(asUser.body.suggestions[0].placeId).toBe('fake-cau-rong');
    });
  });

  describe('REQ-11-6 map provider selection', () => {
    // A configuration of its own, not the developer's: only the values named.
    const configOf = (values: Record<string, string>) =>
      new ConfigService<Env, true>(
        validateEnv({
          NODE_ENV: 'test',
          AUTH_FAKE_GOOGLE_VERIFIER: 'true',
          ...values,
        }),
      );

    it('REQ-11-6: with MAP_PROVIDER unset and VIETMAP_API_KEY set, "cầu rồng" answers fake-cau-rong first and 0 requests go to maps.vietmap.vn', async () => {
      const fetchFn = stubbedFetch(() => jsonAnswer(VIETMAP_SUGGESTIONS));
      vi.stubGlobal('fetch', fetchFn);
      await restartWith({ config: configOf({ VIETMAP_API_KEY: KEY }) });

      const response = await autocomplete({ q: 'cầu rồng', ...DA_NANG });

      expect(response.status).toBe(200);
      expect(response.body.suggestions[0]).toEqual({
        placeId: 'fake-cau-rong',
        name: 'Cầu Rồng',
        address: 'Phường Hải Châu, Thành phố Đà Nẵng',
      });
      expect(hostsOf(fetchFn)).toEqual([]);
    });

    it('REQ-11-6: with MAP_PROVIDER=vietmap and VIETMAP_API_KEY, the search goes to VietMap with that key (REQ-11-7)', async () => {
      const fetchFn = stubbedFetch(() => jsonAnswer(VIETMAP_SUGGESTIONS));
      vi.stubGlobal('fetch', fetchFn);
      await restartWith({
        config: configOf({ MAP_PROVIDER: 'vietmap', VIETMAP_API_KEY: KEY }),
      });

      const response = await autocomplete({ q: 'cầu rồng', ...DA_NANG });

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        suggestions: [
          {
            placeId: 'auto:RAkPcicm-Z3d_NQ',
            name: 'Cầu Rồng',
            address: 'Phường Hải Châu,Thành Phố Đà Nẵng',
          },
        ],
      });
      expect(describeFetchCalls(fetchFn)).toEqual([
        {
          method: 'GET',
          url: 'https://maps.vietmap.vn/api/autocomplete/v4',
          parameters: [
            ['apikey', 'test-services-key'],
            ['display_type', '1'],
            ['focus', '16.0471,108.2208'],
            ['text', 'cầu rồng'],
          ],
        },
      ]);
    });
  });

  describe('REQ-11-7 VietMap requests carry the key and only the needed parameters', () => {
    it('REQ-11-7: autocomplete?q=cầu rồng&lat=16.0471&lng=108.2208 sends one GET with apikey, text, focus and display_type=1, and maps the answer', async () => {
      const fetchFn = stubbedFetch(() => jsonAnswer(VIETMAP_SUGGESTIONS));
      await restartWithVietmap(fetchFn);

      const response = await autocomplete({ q: 'cầu rồng', ...DA_NANG });

      expect(describeFetchCalls(fetchFn)).toEqual([
        {
          method: 'GET',
          url: 'https://maps.vietmap.vn/api/autocomplete/v4',
          parameters: [
            ['apikey', 'test-services-key'],
            ['display_type', '1'],
            ['focus', '16.0471,108.2208'],
            ['text', 'cầu rồng'],
          ],
        },
      ]);
      expect(response.status).toBe(200);
      // The items with an empty ref_id or name are skipped.
      expect(response.body).toEqual({
        suggestions: [
          {
            placeId: 'auto:RAkPcicm-Z3d_NQ',
            name: 'Cầu Rồng',
            address: 'Phường Hải Châu,Thành Phố Đà Nẵng',
          },
        ],
      });
    });

    it('REQ-11-7: 10 items from VietMap answer 200 with the first 5 as suggestions', async () => {
      const items = Array.from({ length: 10 }, (_unused, index) => ({
        [REF_ID]: `auto:item-${index}`,
        name: `Bảo tàng ${index}`,
        address: `Phường ${index},Thành Phố Đà Nẵng`,
      }));
      await restartWithVietmap(stubbedFetch(() => jsonAnswer(items)));

      const response = await autocomplete({ q: 'bảo tàng', ...DA_NANG });

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        suggestions: [0, 1, 2, 3, 4].map((index) => ({
          placeId: `auto:item-${index}`,
          name: `Bảo tàng ${index}`,
          address: `Phường ${index},Thành Phố Đà Nẵng`,
        })),
      });
    });

    it('REQ-11-7: GET /places/auto:RAkPcicm-Z3d_NQ sends one GET to place/v4 with apikey and refid, and answers the place', async () => {
      const fetchFn = stubbedFetch(() => jsonAnswer(VIETMAP_CAU_RONG));
      await restartWithVietmap(fetchFn);

      const response = await place(CAU_RONG_REF);

      expect(describeFetchCalls(fetchFn)).toEqual([
        {
          method: 'GET',
          url: 'https://maps.vietmap.vn/api/place/v4',
          parameters: [
            ['apikey', 'test-services-key'],
            ['refid', 'auto:RAkPcicm-Z3d_NQ'],
          ],
        },
      ]);
      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        placeId: 'auto:RAkPcicm-Z3d_NQ',
        name: 'Cầu Rồng',
        address: 'Cầu Rồng,Phường Hải Châu,Thành Phố Đà Nẵng',
        location: { lat: 16.0611, lng: 108.2272 },
      });
    });

    it('REQ-11-7: a street address without a place name answers 200 named "197 Đường Trần Phú"', async () => {
      await restartWithVietmap(
        stubbedFetch(() => jsonAnswer(VIETMAP_STREET_ADDRESS)),
      );

      const response = await place('auto:street-197');

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        placeId: 'auto:street-197',
        name: '197 Đường Trần Phú',
        address: '197 Đường Trần Phú,Phường Chợ Quán,Thành Phố Hồ Chí Minh',
        location: { lat: 10.759222947000069, lng: 106.67590269100003 },
      });
    });

    it.each([
      ['HTTP 400', () => jsonAnswer({ message: 'Bad Request' }, 400)],
      ['HTTP 404', () => textAnswer('', 404)],
      [
        'HTTP 200 and a lat that is not a number',
        () => jsonAnswer({ ...VIETMAP_CAU_RONG, lat: 'unknown' }),
      ],
      [
        'HTTP 200 and no lng',
        () => jsonAnswer({ display: '', name: '', address: '', lat: 16.0611 }),
      ],
    ])(
      'REQ-11-7: VietMap answering a place call with %s is 404 PLACE_NOT_FOUND',
      async (_label, answer) => {
        const fetchFn = stubbedFetch(answer);
        await restartWithVietmap(fetchFn);

        const response = await place(CAU_RONG_REF);

        expect(response.status).toBe(404);
        expect(response.body).toEqual(NOT_FOUND);
        expect(fetchFn).toHaveBeenCalledTimes(1);
      },
    );
  });

  // OpenSpec change trips-city-destination (PBI-46).
  describe('REQ-46-8 city suggestions', () => {
    const DA_LAT_CITY_SEARCH = { q: 'đà lạt', ...DA_NANG, type: 'city' };

    it('REQ-46-8: q=đà lạt with type=city answers 200 with exactly Thành phố Đà Lạt, and the provider is asked once with type "city"', async () => {
      const response = await autocomplete(DA_LAT_CITY_SEARCH);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        suggestions: [
          {
            placeId: 'fake-thanh-pho-da-lat',
            name: 'Thành phố Đà Lạt',
            address: 'Thành phố Đà Lạt, Tỉnh Lâm Đồng',
          },
        ],
      });
      expect(
        PlaceAutocompleteResponseSchema.safeParse(response.body).success,
      ).toBe(true);
      expect(autocompleteCalls.mock.calls).toEqual([
        [{ query: 'đà lạt', near: DA_NANG_CENTRE, type: 'city' }],
      ]);
      expect(providerCalls()).toEqual({ autocompletePlaces: 1, getPlace: 0 });
    });

    it('REQ-46-8: q=đà nẵng with type=city answers 1 place, Thành phố Đà Nẵng, and none of the museums, the station or the airport', async () => {
      const response = await autocomplete({
        q: 'đà nẵng',
        ...DA_NANG,
        type: 'city',
      });

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        suggestions: [
          {
            placeId: 'fake-thanh-pho-da-nang',
            name: 'Thành phố Đà Nẵng',
            address: 'Thành phố Đà Nẵng',
          },
        ],
      });
    });

    it('REQ-46-8: q=cầu rồng with type=city answers 200 with `suggestions` []', async () => {
      const response = await autocomplete({
        q: 'cầu rồng',
        ...DA_NANG,
        type: 'city',
      });

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ suggestions: [] });
    });

    it('REQ-46-8: q=đà lạt without type answers "Cà phê Đà Lạt Mộng Mơ" and "Chợ Đà Lạt", not "Thành phố Đà Lạt", and the provider input has no type', async () => {
      const response = await autocomplete({ q: 'đà lạt', ...DA_NANG });

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        suggestions: [
          {
            placeId: 'fake-cafe-da-lat-mong-mo',
            name: 'Cà phê Đà Lạt Mộng Mơ',
            address: 'Phường Xuân Hương - Đà Lạt, Tỉnh Lâm Đồng',
          },
          {
            placeId: 'fake-cho-da-lat',
            name: 'Chợ Đà Lạt',
            address: 'Phường Xuân Hương - Đà Lạt, Tỉnh Lâm Đồng',
          },
        ],
      });
      expect(autocompleteCalls.mock.calls).toEqual([
        [{ query: 'đà lạt', near: DA_NANG_CENTRE }],
      ]);
    });

    it('REQ-46-8: q=Đà Nẵng without type still answers the same first 5 places, without Thành phố Đà Nẵng', async () => {
      const response = await autocomplete({ q: 'Đà Nẵng', ...DA_NANG });

      expect(response.status).toBe(200);
      expect(
        PlaceAutocompleteResponseSchema.parse(response.body).suggestions.map(
          (suggestion) => suggestion.placeId,
        ),
      ).toEqual([
        'fake-bao-tang-da-nang',
        'fake-bao-tang-dieu-khac-cham-da-nang',
        'fake-bao-tang-my-thuat-da-nang',
        'fake-ga-da-nang',
        'fake-san-bay-quoc-te-da-nang',
      ]);
    });

    it.each([
      ['type=street', 'street'],
      ['the empty value type=', ''],
      ['type=City (another letter case)', 'City'],
      ['type=cities', 'cities'],
    ])(
      'REQ-46-8: %s answers 400 and the map provider receives 0 calls',
      async (_label, type) => {
        const response = await autocomplete({ q: 'đà lạt', ...DA_NANG, type });

        expect(response.status).toBe(400);
        expect(response.body.statusCode).toBe(400);
        expect(providerCalls()).toEqual({ autocompletePlaces: 0, getPlace: 0 });
      },
    );

    it('REQ-46-8: type given twice (type=city&type=city) answers 400 and the map provider receives 0 calls', async () => {
      const token = await guestToken();

      const response = await http()
        .get(
          '/places/autocomplete?q=%C4%91%C3%A0+l%E1%BA%A1t&lat=16.0471&lng=108.2208&type=city&type=city',
        )
        .set('Authorization', `Bearer ${token}`);

      expect(response.status).toBe(400);
      expect(providerCalls()).toEqual({ autocompletePlaces: 0, getPlace: 0 });
    });

    it('REQ-46-8: type=city with q "a" (1 character) answers 400 and the map provider receives 0 calls (REQ-11-2)', async () => {
      const response = await autocomplete({ q: 'a', ...DA_NANG, type: 'city' });

      expect(response.status).toBe(400);
      expect(providerCalls()).toEqual({ autocompletePlaces: 0, getPlace: 0 });
    });

    it('REQ-46-8: GET /places/fake-thanh-pho-da-lat answers 200 with Thành phố Đà Lạt at 11.9521, 108.4458', async () => {
      const response = await place('fake-thanh-pho-da-lat');

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        placeId: 'fake-thanh-pho-da-lat',
        name: 'Thành phố Đà Lạt',
        address: 'Thành phố Đà Lạt, Tỉnh Lâm Đồng',
        location: { lat: 11.9521, lng: 108.4458 },
      });
      expect(PlaceResponseSchema.safeParse(response.body).success).toBe(true);
      expect(getPlaceCalls.mock.calls).toEqual([['fake-thanh-pho-da-lat']]);
    });

    it('REQ-46-8: a city search without an Authorization header answers 401 AUTH_REQUIRED and the map provider receives 0 calls, while a guest and a Google user both get the city (REQ-11-5)', async () => {
      const guest = await guestToken();
      const user = await userToken(AN);

      const without = await http()
        .get('/places/autocomplete')
        .query(DA_LAT_CITY_SEARCH);
      const callsWithoutToken = providerCalls();
      const asGuest = await autocomplete(DA_LAT_CITY_SEARCH, guest);
      const asUser = await autocomplete(DA_LAT_CITY_SEARCH, user);

      expect(without.status).toBe(401);
      expect(without.body).toEqual({
        statusCode: 401,
        code: 'AUTH_REQUIRED',
        message: expect.any(String),
      });
      expect(callsWithoutToken).toEqual({ autocompletePlaces: 0, getPlace: 0 });
      expect([asGuest.status, asUser.status]).toEqual([200, 200]);
      expect(asGuest.body.suggestions).toEqual([
        {
          placeId: 'fake-thanh-pho-da-lat',
          name: 'Thành phố Đà Lạt',
          address: 'Thành phố Đà Lạt, Tỉnh Lâm Đồng',
        },
      ]);
      expect(asUser.body).toEqual(asGuest.body);
    });

    it('REQ-46-8: a provider that fails a city search answers 502 MAP_PROVIDER_UNAVAILABLE (REQ-11-4)', async () => {
      const failing = new FakeMapProvider(FAKE_PLACES, FAKE_CITIES);
      vi.spyOn(failing, 'autocompletePlaces').mockRejectedValue(
        new MapProviderError(),
      );
      await restartWith({ map: failing });

      const response = await autocomplete(DA_LAT_CITY_SEARCH);

      expect(response.status).toBe(502);
      expect(response.body).toEqual(UNAVAILABLE);
    });
  });

  describe('REQ-46-9 VietMap city search', () => {
    const CITY_QUERY = { q: 'đà lạt', ...DA_NANG, type: 'city' };
    const cityQuery = (q: string) => ({ ...CITY_QUERY, q });
    const FULL_NAME = 'full_name';

    const firstBoundary = (type: number, prefix: string, fullName: string) => ({
      type,
      id: 1,
      name: fullName.slice(prefix.length + 1),
      prefix,
      [FULL_NAME]: fullName,
    });

    /** An Autocomplete v4 item named after its first boundary. */
    const cityItem = (
      type: number,
      prefix: string,
      fullName: string,
    ): Record<string, unknown> => ({
      [REF_ID]: `auto:${fullName}`,
      name: fullName,
      address: '',
      display: fullName,
      boundaries: [firstBoundary(type, prefix, fullName)],
    });

    const suggestionOf = (name: string) => ({
      placeId: `auto:${name}`,
      name,
      address: '',
    });

    it('REQ-46-9: autocomplete?q=đà lạt&lat=16.0471&lng=108.2208&type=city sends one GET with apikey, text, focus, display_type=2 and layers=CITY,DIST, and no other parameter', async () => {
      const fetchFn = stubbedFetch(() => jsonAnswer([]));
      await restartWithVietmap(fetchFn);

      const response = await autocomplete(CITY_QUERY);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ suggestions: [] });
      expect(describeFetchCalls(fetchFn)).toEqual([
        {
          method: 'GET',
          url: 'https://maps.vietmap.vn/api/autocomplete/v4',
          parameters: [
            ['apikey', 'test-services-key'],
            ['display_type', '2'],
            ['focus', '16.0471,108.2208'],
            ['layers', 'CITY,DIST'],
            ['text', 'đà lạt'],
          ],
        },
      ]);
    });

    // The scenario's text `a` is shorter than the 2 characters the endpoint
    // takes (REQ-11-1), so it runs in the adapter unit test. Here the same 5
    // items are searched with "sa pa": the first kept item stays, and of the
    // later ones only the town holds the text.
    it('REQ-46-9: of "Thành phố Đà Lạt", "Quận Ba Đình", "Huyện Côn Đảo", "Thị xã Sa Pa" and "Tỉnh Lâm Đồng", q "sa pa" answers 2 places: the city (first kept) and the town', async () => {
      await restartWithVietmap(
        stubbedFetch(() =>
          jsonAnswer([
            cityItem(1, 'Thành phố', 'Thành phố Đà Lạt'),
            cityItem(1, 'Quận', 'Quận Ba Đình'),
            cityItem(1, 'Huyện', 'Huyện Côn Đảo'),
            cityItem(1, 'Thị xã', 'Thị xã Sa Pa'),
            cityItem(0, 'Tỉnh', 'Tỉnh Lâm Đồng'),
          ]),
        ),
      );

      const response = await autocomplete(cityQuery('sa pa'));

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        suggestions: [
          suggestionOf('Thành phố Đà Lạt'),
          suggestionOf('Thị xã Sa Pa'),
        ],
      });
    });

    it('REQ-46-9: q "đà lạt" answered with "Thành phố Đà Lạt", then Long Xuyên, Vũng Tàu, Bạc Liêu and Bắc Giang holds 1 place, "Thành phố Đà Lạt"', async () => {
      const fetchFn = stubbedFetch(() =>
        jsonAnswer([
          cityItem(1, 'Thành phố', 'Thành phố Đà Lạt'),
          cityItem(1, 'Thành phố', 'Thành phố Long Xuyên'),
          cityItem(1, 'Thành phố', 'Thành phố Vũng Tàu'),
          cityItem(1, 'Thành phố', 'Thành phố Bạc Liêu'),
          cityItem(1, 'Thành phố', 'Thành phố Bắc Giang'),
        ]),
      );
      await restartWithVietmap(fetchFn);

      const response = await autocomplete(cityQuery('đà lạt'));

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        suggestions: [suggestionOf('Thành phố Đà Lạt')],
      });
      expect(fetchFn).toHaveBeenCalledTimes(1);
    });

    it('REQ-46-9: q "vung tau" answered with "Tỉnh Bà Rịa-Vũng Tàu", "Thành phố Vũng Tàu" and "Thành phố Long Xuyên" holds the first 2, in that order', async () => {
      await restartWithVietmap(
        stubbedFetch(() =>
          jsonAnswer([
            cityItem(0, 'Tỉnh', 'Tỉnh Bà Rịa-Vũng Tàu'),
            cityItem(1, 'Thành phố', 'Thành phố Vũng Tàu'),
            cityItem(1, 'Thành phố', 'Thành phố Long Xuyên'),
          ]),
        ),
      );

      const response = await autocomplete(cityQuery('vung tau'));

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        suggestions: [
          suggestionOf('Tỉnh Bà Rịa-Vũng Tàu'),
          suggestionOf('Thành phố Vũng Tàu'),
        ],
      });
    });

    it('REQ-46-9: q "sài gòn" answered with "Thành phố Hồ Chí Minh", "Tỉnh Bà Rịa-Vũng Tàu" and "Tỉnh Bình Dương" holds 1 place, "Thành phố Hồ Chí Minh"', async () => {
      await restartWithVietmap(
        stubbedFetch(() =>
          jsonAnswer([
            cityItem(0, 'Thành phố', 'Thành phố Hồ Chí Minh'),
            cityItem(0, 'Tỉnh', 'Tỉnh Bà Rịa-Vũng Tàu'),
            cityItem(0, 'Tỉnh', 'Tỉnh Bình Dương'),
          ]),
        ),
      );

      const response = await autocomplete(cityQuery('sài gòn'));

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        suggestions: [suggestionOf('Thành phố Hồ Chí Minh')],
      });
    });

    it('REQ-46-9: an item without boundaries, one with boundaries [] and one whose first boundary has type 2 answer 200 with `suggestions` []', async () => {
      const fetchFn = stubbedFetch(() =>
        jsonAnswer([
          { [REF_ID]: 'auto:none', name: 'Đà Lạt', address: '' },
          {
            [REF_ID]: 'auto:empty',
            name: 'Đà Lạt',
            address: '',
            boundaries: [],
          },
          cityItem(2, 'Phường', 'Phường 1'),
        ]),
      );
      await restartWithVietmap(fetchFn);

      const response = await autocomplete(CITY_QUERY);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ suggestions: [] });
      expect(fetchFn).toHaveBeenCalledTimes(1);
    });

    const PROVINCE_NAMES = ['A', 'B', 'C', 'D', 'E', 'F'].map(
      (letter) => `Tỉnh ${letter}`,
    );
    const provinces = (count: number) =>
      PROVINCE_NAMES.slice(0, count).map((name) => cityItem(0, 'Tỉnh', name));
    const DISTRICTS = [1, 2, 3, 4].map((number) =>
      cityItem(1, 'Quận', `Quận ${number}`),
    );

    it('REQ-46-9: q "tỉnh" answered with 10 items, the items 1 to 4 "Quận" and the items 5 to 10 "Tỉnh A" to "Tỉnh F", holds 5 places: the items 5 to 9', async () => {
      await restartWithVietmap(
        stubbedFetch(() => jsonAnswer([...DISTRICTS, ...provinces(6)])),
      );

      const response = await autocomplete(cityQuery('tỉnh'));

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        suggestions: ['Tỉnh A', 'Tỉnh B', 'Tỉnh C', 'Tỉnh D', 'Tỉnh E'].map(
          (name) => suggestionOf(name),
        ),
      });
    });

    it('REQ-46-9: q "tỉnh" answered with 4 "Quận" items and 5 provinces (the 5 kept items exactly) holds the 5 provinces, and with 4 provinces it holds 4', async () => {
      await restartWithVietmap(
        stubbedFetch(() => jsonAnswer([...DISTRICTS, ...provinces(5)])),
      );
      const five = await autocomplete(cityQuery('tỉnh'));
      await restartWithVietmap(
        stubbedFetch(() => jsonAnswer([...DISTRICTS, ...provinces(4)])),
      );
      const four = await autocomplete(cityQuery('tỉnh'));

      expect([five.status, four.status]).toEqual([200, 200]);
      expect(five.body).toEqual({
        suggestions: ['Tỉnh A', 'Tỉnh B', 'Tỉnh C', 'Tỉnh D', 'Tỉnh E'].map(
          (name) => suggestionOf(name),
        ),
      });
      expect(four.body).toEqual({
        suggestions: ['Tỉnh A', 'Tỉnh B', 'Tỉnh C', 'Tỉnh D'].map((name) =>
          suggestionOf(name),
        ),
      });
    });

    it('REQ-46-9: with MAP_PROVIDER=vietmap, type=street answers 400 and 0 requests go to maps.vietmap.vn (REQ-46-8)', async () => {
      const fetchFn = stubbedFetch(() => jsonAnswer([]));
      await restartWithVietmap(fetchFn);

      const response = await autocomplete({ ...CITY_QUERY, type: 'street' });

      expect(response.status).toBe(400);
      expect(hostsOf(fetchFn)).toEqual([]);
    });

    it('REQ-11-7: the same search without type still sends display_type=1 and no layers parameter', async () => {
      const fetchFn = stubbedFetch(() => jsonAnswer([]));
      await restartWithVietmap(fetchFn);

      const response = await autocomplete({ q: 'đà lạt', ...DA_NANG });

      expect(response.status).toBe(200);
      expect(describeFetchCalls(fetchFn)).toEqual([
        {
          method: 'GET',
          url: 'https://maps.vietmap.vn/api/autocomplete/v4',
          parameters: [
            ['apikey', 'test-services-key'],
            ['display_type', '1'],
            ['focus', '16.0471,108.2208'],
            ['text', 'đà lạt'],
          ],
        },
      ]);
    });
  });
});
