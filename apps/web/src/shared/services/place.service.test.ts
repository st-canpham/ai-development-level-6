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
import { PlaceService } from './place.service';

// OpenSpec change add-place-search (PBI-11): the place calls of the web
// client. The real ENDPOINT is used; only the environment is mocked, so
// requests go to a fixed base URL, and an axios adapter stands in for the
// network.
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

const CAU_RONG_SUGGESTION = {
  placeId: 'fake-cau-rong',
  name: 'Cầu Rồng',
  address: 'Phường Hải Châu, Thành phố Đà Nẵng',
};
const CAU_SONG_HAN_SUGGESTION = {
  placeId: 'fake-cau-song-han',
  name: 'Cầu Sông Hàn',
  address: 'Phường Hải Châu, Thành phố Đà Nẵng',
};
const CAU_RONG = {
  ...CAU_RONG_SUGGESTION,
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
const DA_NANG_QUERY = { q: 'cầu', lat: 16.0471, lng: 108.2208 };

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

/** Method, URL without query, query parameters and auth headers of a request. */
const describeCall = (config: InternalAxiosRequestConfig) => {
  const url = new URL(axios.getUri(config));
  return {
    method: config.method,
    url: `${url.origin}${url.pathname}`,
    parameters: [...url.searchParams.entries()].sort(([a], [b]) =>
      a.localeCompare(b),
    ),
    authClient: AxiosHeaders.from(config.headers).get('X-Auth-Client'),
    authorization: AxiosHeaders.from(config.headers).get('Authorization'),
  };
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

describe('REQ-11-1 PlaceService.autocomplete', () => {
  it('REQ-11-1: gets /places/autocomplete with q, lat and lng as the signed-in guest, and resolves to the suggestions', async () => {
    handle = () => ({
      status: 200,
      data: { suggestions: [CAU_RONG_SUGGESTION, CAU_SONG_HAN_SUGGESTION] },
    });

    const suggestions = await new PlaceService().autocomplete(DA_NANG_QUERY);

    expect(suggestions).toEqual([CAU_RONG_SUGGESTION, CAU_SONG_HAN_SUGGESTION]);
    expect(calls.map(describeCall)).toEqual([
      {
        method: 'get',
        url: 'http://api.test/places/autocomplete',
        parameters: [
          ['lat', '16.0471'],
          ['lng', '108.2208'],
          ['q', 'cầu'],
        ],
        authClient: 'web',
        authorization: 'Bearer guest-access',
      },
    ]);
  });

  it('REQ-11-1: resolves to [] when the api answers no suggestions', async () => {
    handle = () => ({ status: 200, data: { suggestions: [] } });

    await expect(
      new PlaceService().autocomplete({ q: 'zzqx', lat: 16, lng: 106 }),
    ).resolves.toEqual([]);
    expect(calls.map(describeCall)).toEqual([
      {
        method: 'get',
        url: 'http://api.test/places/autocomplete',
        parameters: [
          ['lat', '16'],
          ['lng', '106'],
          ['q', 'zzqx'],
        ],
        authClient: 'web',
        authorization: 'Bearer guest-access',
      },
    ]);
  });

  it('REQ-11-1: hands its signal to the request, so an older search can be cancelled', async () => {
    handle = () => ({ status: 200, data: { suggestions: [] } });
    const controller = new AbortController();

    await new PlaceService().autocomplete(DA_NANG_QUERY, controller.signal);

    expect(calls.map((config) => config.signal)).toEqual([controller.signal]);
  });

  it('REQ-11-4: rejects with the 502 MAP_PROVIDER_UNAVAILABLE answer of the api', async () => {
    handle = () => ({ status: 502, data: UNAVAILABLE });

    const error = await failureOf(() =>
      new PlaceService().autocomplete(DA_NANG_QUERY),
    );

    expect(error).toBeInstanceOf(AxiosError);
    expect(error.response?.status).toBe(502);
    expect(error.response?.data).toEqual(UNAVAILABLE);
    expect(calls).toHaveLength(1);
  });
});

// OpenSpec change trips-city-destination (PBI-46): the destination box of the
// home page searches cities. The contract pinned here:
// `PlaceService.autocomplete({ q, lat, lng, type: 'city' }, signal?)`, the
// query being the `PlaceAutocompleteQuery` of @travel/shared.
describe('REQ-46-10 PlaceService.autocomplete with a type', () => {
  const DA_LAT_CITY = {
    placeId: 'fake-thanh-pho-da-lat',
    name: 'Thành phố Đà Lạt',
    address: 'Thành phố Đà Lạt, Tỉnh Lâm Đồng',
  };

  it('REQ-46-10: a city search gets /places/autocomplete with q, lat, lng and type=city, and resolves to the cities (REQ-46-8)', async () => {
    handle = () => ({ status: 200, data: { suggestions: [DA_LAT_CITY] } });

    const suggestions = await new PlaceService().autocomplete({
      q: 'đà lạt',
      lat: 16.0471,
      lng: 108.2208,
      type: 'city',
    });

    expect(suggestions).toEqual([DA_LAT_CITY]);
    expect(calls.map(describeCall)).toEqual([
      {
        method: 'get',
        url: 'http://api.test/places/autocomplete',
        parameters: [
          ['lat', '16.0471'],
          ['lng', '108.2208'],
          ['q', 'đà lạt'],
          ['type', 'city'],
        ],
        authClient: 'web',
        authorization: 'Bearer guest-access',
      },
    ]);
  });

  it('REQ-46-10: a search without a type, or with type undefined, sends no type parameter (the search of /map is unchanged)', async () => {
    handle = () => ({ status: 200, data: { suggestions: [] } });
    const service = new PlaceService();

    await service.autocomplete({ q: 'đà lạt', lat: 16.0471, lng: 108.2208 });
    await service.autocomplete({
      q: 'đà lạt',
      lat: 16.0471,
      lng: 108.2208,
      type: undefined,
    });

    expect(calls.map((config) => describeCall(config).parameters)).toEqual([
      [
        ['lat', '16.0471'],
        ['lng', '108.2208'],
        ['q', 'đà lạt'],
      ],
      [
        ['lat', '16.0471'],
        ['lng', '108.2208'],
        ['q', 'đà lạt'],
      ],
    ]);
  });

  it('REQ-46-10: a city search hands its signal to the request', async () => {
    handle = () => ({ status: 200, data: { suggestions: [] } });
    const controller = new AbortController();

    await new PlaceService().autocomplete(
      { q: 'đà lạt', lat: 16.0471, lng: 108.2208, type: 'city' },
      controller.signal,
    );

    expect(calls.map((config) => config.signal)).toEqual([controller.signal]);
  });
});

describe('REQ-11-3 PlaceService.getPlace', () => {
  it('REQ-11-3: gets /places/fake-cau-rong as the signed-in guest and resolves to the place with its location', async () => {
    handle = () => ({ status: 200, data: CAU_RONG });

    const place = await new PlaceService().getPlace('fake-cau-rong');

    expect(place).toEqual(CAU_RONG);
    expect(calls.map(describeCall)).toEqual([
      {
        method: 'get',
        url: 'http://api.test/places/fake-cau-rong',
        parameters: [],
        authClient: 'web',
        authorization: 'Bearer guest-access',
      },
    ]);
  });

  it('REQ-11-3: encodes the place id auto:RAkPcicm-Z3d_NQ in the path', async () => {
    handle = () => ({
      status: 200,
      data: { ...CAU_RONG, placeId: 'auto:RAkPcicm-Z3d_NQ' },
    });

    await new PlaceService().getPlace('auto:RAkPcicm-Z3d_NQ');

    expect(calls.map((config) => config.url)).toEqual([
      'places/auto%3ARAkPcicm-Z3d_NQ',
    ]);
    expect(calls.map(describeCall)).toEqual([
      {
        method: 'get',
        url: 'http://api.test/places/auto%3ARAkPcicm-Z3d_NQ',
        parameters: [],
        authClient: 'web',
        authorization: 'Bearer guest-access',
      },
    ]);
  });

  it('REQ-11-3: hands its signal to the request', async () => {
    handle = () => ({ status: 200, data: CAU_RONG });
    const controller = new AbortController();

    await new PlaceService().getPlace('fake-cau-rong', controller.signal);

    expect(calls.map((config) => config.signal)).toEqual([controller.signal]);
  });

  it('REQ-11-3: rejects with the 404 PLACE_NOT_FOUND answer of the api', async () => {
    handle = () => ({ status: 404, data: NOT_FOUND });

    const error = await failureOf(() =>
      new PlaceService().getPlace('fake-unknown-place'),
    );

    expect(error).toBeInstanceOf(AxiosError);
    expect(error.response?.status).toBe(404);
    expect(error.response?.data).toEqual(NOT_FOUND);
  });

  it('REQ-11-4: rejects with the 502 MAP_PROVIDER_UNAVAILABLE answer of the api', async () => {
    handle = () => ({ status: 502, data: UNAVAILABLE });

    const error = await failureOf(() =>
      new PlaceService().getPlace('fake-cau-rong'),
    );

    expect(error).toBeInstanceOf(AxiosError);
    expect(error.response?.status).toBe(502);
    expect(error.response?.data).toEqual(UNAVAILABLE);
  });
});
