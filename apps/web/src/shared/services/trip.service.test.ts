import axios, {
  AxiosError,
  AxiosHeaders,
  type AxiosAdapter,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from 'axios';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { authSessionStore } from '@core/services/auth-session.store';
import { TripService } from './trip.service';

// OpenSpec change add-trips (PBI-46): the trip calls of the web client. The
// real ENDPOINT is used; only the environment is mocked, so requests go to a
// fixed base URL, and an axios adapter stands in for the network.
vi.mock('@config/environment', () => ({
  environment: {
    apiBaseUrl: 'http://api.test',
    vietmapTilemapKey: '',
    googleClientId: '',
  },
}));

interface Reply {
  status: number;
  data?: unknown;
}

const GUEST = {
  id: '00000000-0000-4000-8000-0000000000a1',
  role: 'guest' as const,
  email: null,
  displayName: null,
  avatarUrl: null,
};
const TRIP_ID = '3f2b8c1e-5d4a-4e6f-9a7b-1c2d3e4f5a6b';
// A trip the person has not named: `name` is null (no default name).
const CAU_RONG_TRIP = {
  id: TRIP_ID,
  name: null,
  destination: {
    name: 'Cầu Rồng',
    address: 'Phường Hải Châu, Thành phố Đà Nẵng',
    location: { lat: 16.0611, lng: 108.2272 },
  },
  dayCount: 3,
  startDate: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};
const HUE_TRIP = {
  ...CAU_RONG_TRIP,
  id: '00000000-0000-4000-8000-000000000002',
  name: 'Huế',
  dayCount: 2,
  startDate: '2027-01-15',
};
// The same trips while the api could not read the destination from the map
// provider: `destination` is null.
const CAU_RONG_TRIP_WITHOUT_DESTINATION = {
  ...CAU_RONG_TRIP,
  destination: null,
};
const HUE_TRIP_WITHOUT_DESTINATION = { ...HUE_TRIP, destination: null };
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

const calls: InternalAxiosRequestConfig[] = [];
let handle: (config: InternalAxiosRequestConfig) => Reply;

// Records every request axios sends and answers with `handle`; non-2xx
// answers reject like axios' own adapters do.
const fakeAdapter: AxiosAdapter = async (config) => {
  calls.push(config);
  const { status, data } = handle(config);
  const response: AxiosResponse = {
    data,
    status,
    statusText: String(status),
    headers: {},
    config,
  };
  if (status >= 200 && status < 300) {
    return response;
  }
  throw new AxiosError(
    `Request failed with status code ${status}`,
    AxiosError.ERR_BAD_RESPONSE,
    config,
    {},
    response,
  );
};

/** An axios error as the adapter makes it for the answer `status`, `data`. */
const axiosErrorOf = (status: number, data?: unknown): AxiosError => {
  const config = { headers: new AxiosHeaders() } as InternalAxiosRequestConfig;
  return new AxiosError(
    `Request failed with status code ${status}`,
    AxiosError.ERR_BAD_RESPONSE,
    config,
    {},
    { data, status, statusText: String(status), headers: {}, config },
  );
};

/** The body of a request as the api receives it (`undefined` without one). */
const bodyOf = (config: InternalAxiosRequestConfig): unknown =>
  typeof config.data === 'string'
    ? (JSON.parse(config.data) as unknown)
    : (config.data as unknown);

/** Method, URL, query parameters, body and auth headers of a request. */
const describeCall = (config: InternalAxiosRequestConfig) => {
  const url = new URL(axios.getUri(config));
  return {
    method: config.method,
    url: `${url.origin}${url.pathname}`,
    parameters: [...url.searchParams.entries()],
    body: bodyOf(config),
    authClient: AxiosHeaders.from(config.headers).get('X-Auth-Client'),
    authorization: AxiosHeaders.from(config.headers).get('Authorization'),
  };
};

const AS_GUEST = {
  parameters: [],
  authClient: 'web',
  authorization: 'Bearer guest-access',
};

/** The rejection of a call, whether it throws or rejects. */
const failureOf = async (run: () => Promise<unknown>): Promise<AxiosError> => {
  try {
    await run();
  } catch (error) {
    return error as AxiosError;
  }
  throw new Error('expected the call to fail');
};

const originalAdapter = axios.defaults.adapter;

beforeAll(() => {
  axios.defaults.adapter = fakeAdapter;
});

afterAll(() => {
  axios.defaults.adapter = originalAdapter;
});

beforeEach(() => {
  calls.length = 0;
  authSessionStore.clear();
  authSessionStore.set({
    accessToken: 'guest-access',
    accessTokenExpiresIn: 900,
    refreshTokenExpiresAt: '2026-01-31T00:00:00.000Z',
    user: GUEST,
  });
  vi.stubGlobal('navigator', {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  authSessionStore.clear();
});

describe('REQ-46-1 TripService.createTrip', () => {
  it('REQ-46-1: posts { destinationPlaceId: "fake-cau-rong", dayCount: 3 } to /trips as the guest and resolves to the created trip', async () => {
    handle = () => ({ status: 201, data: CAU_RONG_TRIP });

    const trip = await new TripService().createTrip({
      destinationPlaceId: 'fake-cau-rong',
      dayCount: 3,
    });

    expect(trip).toEqual(CAU_RONG_TRIP);
    expect(calls.map(describeCall)).toEqual([
      {
        method: 'post',
        url: 'http://api.test/trips',
        body: { destinationPlaceId: 'fake-cau-rong', dayCount: 3 },
        ...AS_GUEST,
      },
    ]);
  });

  it('REQ-46-1: sends the start date 2027-01-15 and the name when they are given', async () => {
    handle = () => ({ status: 201, data: HUE_TRIP });

    await new TripService().createTrip({
      destinationPlaceId: 'fake-ho-xuan-huong',
      name: 'Đà Lạt mùa xuân',
      dayCount: 2,
      startDate: '2027-01-15',
    });

    expect(calls.map(bodyOf)).toEqual([
      {
        destinationPlaceId: 'fake-ho-xuan-huong',
        name: 'Đà Lạt mùa xuân',
        dayCount: 2,
        startDate: '2027-01-15',
      },
    ]);
  });

  it('REQ-46-1: rejects with the 502 MAP_PROVIDER_UNAVAILABLE answer of the api', async () => {
    handle = () => ({ status: 502, data: UNAVAILABLE });

    const error = await failureOf(() =>
      new TripService().createTrip({
        destinationPlaceId: 'fake-cau-rong',
        dayCount: 3,
      }),
    );

    expect(error).toBeInstanceOf(AxiosError);
    expect(error.response?.status).toBe(502);
    expect(error.response?.data).toEqual(UNAVAILABLE);
    expect(calls).toHaveLength(1);
  });

  it('REQ-46-1: rejects with the 404 PLACE_NOT_FOUND answer of the api', async () => {
    handle = () => ({ status: 404, data: PLACE_NOT_FOUND });

    const error = await failureOf(() =>
      new TripService().createTrip({
        destinationPlaceId: 'fake-khong-co',
        dayCount: 3,
      }),
    );

    expect(error).toBeInstanceOf(AxiosError);
    expect(error.response?.status).toBe(404);
    expect(error.response?.data).toEqual(PLACE_NOT_FOUND);
  });
});

describe('REQ-46-3 TripService.listTrips and getTrip', () => {
  it('REQ-46-3: gets /trips as the guest and resolves to the trips in the order of the answer', async () => {
    handle = () => ({
      status: 200,
      data: { trips: [HUE_TRIP, CAU_RONG_TRIP] },
    });

    const trips = await new TripService().listTrips();

    expect(trips).toEqual([HUE_TRIP, CAU_RONG_TRIP]);
    expect(calls.map(describeCall)).toEqual([
      {
        method: 'get',
        url: 'http://api.test/trips',
        body: undefined,
        ...AS_GUEST,
      },
    ]);
  });

  it('REQ-46-3: resolves to [] when the api answers { trips: [] }', async () => {
    handle = () => ({ status: 200, data: { trips: [] } });

    await expect(new TripService().listTrips()).resolves.toEqual([]);
  });

  it('REQ-46-3: listTrips hands its signal to the request', async () => {
    handle = () => ({ status: 200, data: { trips: [] } });
    const controller = new AbortController();

    await new TripService().listTrips(controller.signal);

    expect(calls.map((config) => config.signal)).toEqual([controller.signal]);
  });

  it('REQ-46-3: gets /trips/3f2b8c1e-5d4a-4e6f-9a7b-1c2d3e4f5a6b as the guest and resolves to the trip', async () => {
    handle = () => ({ status: 200, data: CAU_RONG_TRIP });

    const trip = await new TripService().getTrip(TRIP_ID);

    expect(trip).toEqual(CAU_RONG_TRIP);
    expect(calls.map(describeCall)).toEqual([
      {
        method: 'get',
        url: `http://api.test/trips/${TRIP_ID}`,
        body: undefined,
        ...AS_GUEST,
      },
    ]);
  });

  it('REQ-46-3: getTrip resolves to a trip with name null and destination null as the api answers it', async () => {
    handle = () => ({ status: 200, data: CAU_RONG_TRIP_WITHOUT_DESTINATION });

    const trip = await new TripService().getTrip(TRIP_ID);

    expect(trip).toEqual({
      id: TRIP_ID,
      name: null,
      destination: null,
      dayCount: 3,
      startDate: null,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });
  });

  it('REQ-46-3: listTrips keeps destination null of the trips whose destination the api could not read', async () => {
    handle = () => ({
      status: 200,
      data: { trips: [HUE_TRIP_WITHOUT_DESTINATION, CAU_RONG_TRIP] },
    });

    const trips = await new TripService().listTrips();

    expect(trips).toEqual([HUE_TRIP_WITHOUT_DESTINATION, CAU_RONG_TRIP]);
    expect(trips.map((trip) => [trip.name, trip.destination?.name])).toEqual([
      ['Huế', undefined],
      [null, 'Cầu Rồng'],
    ]);
  });

  it('REQ-46-3: an id typed in the address bar is encoded in the path ("a/b?c" is one path part)', async () => {
    handle = () => ({ status: 404, data: RESOURCE_NOT_FOUND });

    await failureOf(() => new TripService().getTrip('a/b?c'));

    expect(calls.map((config) => config.url)).toEqual(['trips/a%2Fb%3Fc']);
  });

  it('REQ-46-3: getTrip hands its signal to the request', async () => {
    handle = () => ({ status: 200, data: CAU_RONG_TRIP });
    const controller = new AbortController();

    await new TripService().getTrip(TRIP_ID, controller.signal);

    expect(calls.map((config) => config.signal)).toEqual([controller.signal]);
  });

  it('REQ-46-3: getTrip rejects with the 404 RESOURCE_NOT_FOUND answer of the api, which isTripNotFound tells apart', async () => {
    handle = () => ({ status: 404, data: RESOURCE_NOT_FOUND });
    const service = new TripService();

    const error = await failureOf(() => service.getTrip(TRIP_ID));

    expect(error).toBeInstanceOf(AxiosError);
    expect(error.response?.status).toBe(404);
    expect(error.response?.data).toEqual(RESOURCE_NOT_FOUND);
    expect(service.isTripNotFound(error)).toBe(true);
  });
});

describe('REQ-46-3 TripService.isTripNotFound', () => {
  it('REQ-46-3: true for the 404 RESOURCE_NOT_FOUND answer', () => {
    expect(
      new TripService().isTripNotFound(axiosErrorOf(404, RESOURCE_NOT_FOUND)),
    ).toBe(true);
  });

  it.each([
    ['a 404 with another code', axiosErrorOf(404, PLACE_NOT_FOUND)],
    ['a 502', axiosErrorOf(502, UNAVAILABLE)],
    ['a 500 without a body', axiosErrorOf(500)],
    [
      'a 401',
      axiosErrorOf(401, {
        statusCode: 401,
        code: 'AUTH_REQUIRED',
        message: 'Sign-in required',
      }),
    ],
    [
      'a 400 that names the code in its message',
      axiosErrorOf(400, {
        statusCode: 400,
        message: 'RESOURCE_NOT_FOUND',
      }),
    ],
    [
      'a request without an answer',
      new AxiosError('Network Error', AxiosError.ERR_NETWORK),
    ],
    ['an error that is not of axios', new Error('RESOURCE_NOT_FOUND')],
    ['a plain object', { response: { status: 404, data: RESOURCE_NOT_FOUND } }],
    ['null', null],
    ['undefined', undefined],
  ])('REQ-46-3: false for %s', (_label, error) => {
    expect(new TripService().isTripNotFound(error)).toBe(false);
  });
});

describe('REQ-46-4 TripService.updateTrip', () => {
  it('REQ-46-4: patches /trips/:tripId with { name: "Huế mùa xuân" } as the guest and resolves to the changed trip', async () => {
    const changed = { ...HUE_TRIP, name: 'Huế mùa xuân' };
    handle = () => ({ status: 200, data: changed });

    const trip = await new TripService().updateTrip(HUE_TRIP.id, {
      name: 'Huế mùa xuân',
    });

    expect(trip).toEqual(changed);
    expect(calls.map(describeCall)).toEqual([
      {
        method: 'patch',
        url: `http://api.test/trips/${HUE_TRIP.id}`,
        body: { name: 'Huế mùa xuân' },
        ...AS_GUEST,
      },
    ]);
  });

  it('REQ-46-4: { dayCount: 5 } on an unnamed trip is sent without a name, and the answer with name null and destination null is kept', async () => {
    const changed = { ...CAU_RONG_TRIP_WITHOUT_DESTINATION, dayCount: 5 };
    handle = () => ({ status: 200, data: changed });

    const trip = await new TripService().updateTrip(TRIP_ID, { dayCount: 5 });

    expect(trip).toEqual(changed);
    expect(calls).toHaveLength(1);
    expect(JSON.parse(String(calls[0]?.data))).toEqual({ dayCount: 5 });
  });

  it('REQ-46-4: { startDate: null } is sent as null, so the api clears the start date', async () => {
    handle = () => ({ status: 200, data: { ...HUE_TRIP, startDate: null } });

    await new TripService().updateTrip(HUE_TRIP.id, { startDate: null });

    expect(calls.map(bodyOf)).toEqual([{ startDate: null }]);
  });

  it('REQ-46-4: the three fields are sent together', async () => {
    handle = () => ({ status: 200, data: HUE_TRIP });

    await new TripService().updateTrip(HUE_TRIP.id, {
      name: 'Huế',
      dayCount: 5,
      startDate: '2027-01-15',
    });

    expect(calls.map(bodyOf)).toEqual([
      { name: 'Huế', dayCount: 5, startDate: '2027-01-15' },
    ]);
  });

  it('REQ-46-4: rejects with the 404 RESOURCE_NOT_FOUND answer of the api', async () => {
    handle = () => ({ status: 404, data: RESOURCE_NOT_FOUND });

    const error = await failureOf(() =>
      new TripService().updateTrip(TRIP_ID, { name: 'Của tôi' }),
    );

    expect(error).toBeInstanceOf(AxiosError);
    expect(error.response?.status).toBe(404);
    expect(error.response?.data).toEqual(RESOURCE_NOT_FOUND);
  });

  it('REQ-46-2: rejects with the 400 answer of the api', async () => {
    handle = () => ({
      status: 400,
      data: { statusCode: 400, message: 'Validation failed' },
    });

    const error = await failureOf(() =>
      new TripService().updateTrip(TRIP_ID, { dayCount: 31 }),
    );

    expect(error).toBeInstanceOf(AxiosError);
    expect(error.response?.status).toBe(400);
  });
});

describe('REQ-46-5 TripService.deleteTrip', () => {
  it('REQ-46-5: deletes /trips/:tripId as the guest and resolves with nothing on 204', async () => {
    handle = () => ({ status: 204, data: '' });

    await expect(
      new TripService().deleteTrip(TRIP_ID),
    ).resolves.toBeUndefined();

    expect(calls.map(describeCall)).toEqual([
      {
        method: 'delete',
        url: `http://api.test/trips/${TRIP_ID}`,
        body: undefined,
        ...AS_GUEST,
      },
    ]);
  });

  it('REQ-46-5: rejects with the 404 RESOURCE_NOT_FOUND answer of a second delete', async () => {
    handle = () => ({ status: 404, data: RESOURCE_NOT_FOUND });

    const error = await failureOf(() => new TripService().deleteTrip(TRIP_ID));

    expect(error).toBeInstanceOf(AxiosError);
    expect(error.response?.status).toBe(404);
    expect(error.response?.data).toEqual(RESOURCE_NOT_FOUND);
    expect(calls).toHaveLength(1);
  });
});
