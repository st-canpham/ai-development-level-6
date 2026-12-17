import axios, {
  AxiosError,
  AxiosHeaders,
  type AxiosAdapter,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from 'axios';
import type { TokenPairResponse } from '@travel/shared';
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
import { ApiService, refreshSession } from './api.service';
import { authSessionStore } from './auth-session.store';

// Characterization tests (OpenSpec auth, archived change
// add-guest-and-google-sign-in) for the web HTTP client: refresh sharing and
// one retry after `401 AUTH_TOKEN_EXPIRED`.

// The vitest config does not resolve the tsconfig `@config/*` aliases, so the
// two config modules are mocked; the values mirror src/config/endpoint.ts.
vi.mock('@config/endpoint', () => ({
  ENDPOINT: {
    health: { index: 'health' },
    auth: {
      guest: 'auth/guest',
      google: 'auth/google',
      refresh: 'auth/refresh',
      logout: 'auth/logout',
    },
    me: { index: 'me' },
  },
}));
vi.mock('@config/environment', () => ({
  environment: {
    apiBaseUrl: 'http://api.test',
    googleMapsKey: '',
    googleClientId: '',
  },
}));

interface Reply {
  status: number;
  data?: unknown;
}

const USER = {
  id: '00000000-0000-4000-8000-000000000001',
  role: 'user' as const,
  email: 'an@example.com',
  displayName: 'An Nguyen',
  avatarUrl: null,
};

const tokens = (accessToken: string): TokenPairResponse => ({
  accessToken,
  accessTokenExpiresIn: 900,
  refreshTokenExpiresAt: '2026-02-09T00:00:00.000Z',
  user: USER,
});

const authError = (code: string, statusCode = 401): Reply => ({
  status: statusCode,
  data: { statusCode, code, message: code },
});

const calls: InternalAxiosRequestConfig[] = [];
let handle: (config: InternalAxiosRequestConfig) => Reply | Promise<Reply>;

// Stands in for the network: records every request axios sends and answers
// with `handle`; non-2xx answers reject like axios' own adapters do.
const fakeAdapter: AxiosAdapter = async (config) => {
  calls.push(config);
  const { status, data } = await handle(config);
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

const header = (config: InternalAxiosRequestConfig, name: string) =>
  AxiosHeaders.from(config.headers).get(name);

const summary = (config: InternalAxiosRequestConfig) =>
  `${config.method?.toUpperCase()} ${config.url} ${header(config, 'Authorization') ?? '-'}`;

const deferred = <T>() => {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
};

const caught = async (promise: Promise<unknown>): Promise<AxiosError> => {
  try {
    await promise;
  } catch (error) {
    return error as AxiosError;
  }
  throw new Error('expected the promise to reject');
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
  // No Web Locks by default; one test stubs them.
  vi.stubGlobal('navigator', {});
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('PBI-5 refreshSession', () => {
  it('PBI-5: posts {} to auth/refresh with X-Auth-Client web and credentials', async () => {
    handle = () => ({ status: 200, data: tokens('access-2') });

    await refreshSession();

    expect(calls).toHaveLength(1);
    expect(calls[0].method).toBe('post');
    expect(calls[0].baseURL).toBe('http://api.test');
    expect(calls[0].url).toBe('auth/refresh');
    expect(calls[0].data).toBe('{}');
    expect(calls[0].withCredentials).toBe(true);
    expect(header(calls[0], 'X-Auth-Client')).toBe('web');
  });

  it('PBI-5: stores the new access token and user in memory', async () => {
    handle = () => ({ status: 200, data: tokens('access-2') });

    const result = await refreshSession();

    expect(result).toEqual(tokens('access-2'));
    expect(authSessionStore.getSession()).toEqual({
      accessToken: 'access-2',
      user: USER,
    });
  });

  it('PBI-5: concurrent calls share one in-flight refresh request', async () => {
    const answer = deferred<Reply>();
    handle = () => answer.promise;

    const first = refreshSession();
    const second = refreshSession();
    await vi.waitFor(() => expect(calls).toHaveLength(1));
    answer.resolve({ status: 200, data: tokens('access-2') });

    expect(second).toBe(first);
    expect(await first).toEqual(tokens('access-2'));
    expect(await second).toEqual(tokens('access-2'));
    expect(calls).toHaveLength(1);
  });

  it('PBI-5: a call after the shared refresh settled sends a new request', async () => {
    handle = () => ({ status: 200, data: tokens('access-2') });
    await Promise.all([refreshSession(), refreshSession()]);
    handle = () => ({ status: 200, data: tokens('access-3') });

    await refreshSession();

    expect(calls).toHaveLength(2);
    expect(authSessionStore.getAccessToken()).toBe('access-3');
  });

  it('PBI-5: runs the refresh inside the travel-auth-refresh Web Lock when available', async () => {
    const request = vi.fn(
      (_name: string, task: () => Promise<TokenPairResponse>) => task(),
    );
    vi.stubGlobal('navigator', { locks: { request } });
    handle = () => ({ status: 200, data: tokens('access-2') });

    await Promise.all([refreshSession(), refreshSession()]);

    expect(request).toHaveBeenCalledTimes(1);
    expect(request.mock.calls[0][0]).toBe('travel-auth-refresh');
    expect(calls).toHaveLength(1);
  });

  it('PBI-5: a failed refresh clears the session and rejects with the 401', async () => {
    authSessionStore.set(tokens('access-1'));
    handle = () => authError('REFRESH_TOKEN_INVALID');

    const error = await caught(refreshSession());

    expect(error.response?.status).toBe(401);
    expect(error.response?.data).toEqual({
      statusCode: 401,
      code: 'REFRESH_TOKEN_INVALID',
      message: 'REFRESH_TOKEN_INVALID',
    });
    expect(authSessionStore.getSession()).toBe(null);
  });
});

describe('PBI-4 ApiService sends the access token', () => {
  it('PBI-4: adds Authorization: Bearer with the stored access token', async () => {
    authSessionStore.set(tokens('access-1'));
    handle = () => ({ status: 200, data: USER });

    const result = await new ApiService().get(['me']);

    expect(result).toEqual(USER);
    expect(summary(calls[0])).toBe('GET me Bearer access-1');
    expect(header(calls[0], 'X-Auth-Client')).toBe('web');
    expect(calls[0].withCredentials).toBe(true);
  });

  it('PBI-4: sends no Authorization header without a session', async () => {
    handle = () => ({ status: 200, data: {} });

    await new ApiService().get(['health']);

    expect(summary(calls[0])).toBe('GET health -');
  });
});

describe('PBI-5 ApiService retries once after AUTH_TOKEN_EXPIRED', () => {
  it('PBI-5: refreshes and retries the request with the new access token', async () => {
    authSessionStore.set(tokens('access-1'));
    handle = (config) => {
      if (config.url === 'auth/refresh') {
        return { status: 200, data: tokens('access-2') };
      }
      return header(config, 'Authorization') === 'Bearer access-2'
        ? { status: 200, data: USER }
        : authError('AUTH_TOKEN_EXPIRED');
    };

    const result = await new ApiService().get(['me']);

    expect(result).toEqual(USER);
    expect(calls.map(summary)).toEqual([
      'GET me Bearer access-1',
      'POST auth/refresh -',
      'GET me Bearer access-2',
    ]);
  });

  it('PBI-5: does not loop when the retried request is expired again', async () => {
    authSessionStore.set(tokens('access-1'));
    handle = (config) =>
      config.url === 'auth/refresh'
        ? { status: 200, data: tokens('access-2') }
        : authError('AUTH_TOKEN_EXPIRED');

    const error = await caught(new ApiService().get(['me']));

    expect(error.response?.status).toBe(401);
    expect(calls.map(summary)).toEqual([
      'GET me Bearer access-1',
      'POST auth/refresh -',
      'GET me Bearer access-2',
    ]);
  });

  it('PBI-5: rejects with the original error and clears the session when the refresh fails', async () => {
    authSessionStore.set(tokens('access-1'));
    handle = (config) =>
      config.url === 'auth/refresh'
        ? authError('REFRESH_TOKEN_INVALID')
        : authError('AUTH_TOKEN_EXPIRED');

    const error = await caught(new ApiService().get(['me']));

    expect(error.response?.data).toEqual({
      statusCode: 401,
      code: 'AUTH_TOKEN_EXPIRED',
      message: 'AUTH_TOKEN_EXPIRED',
    });
    expect(calls.map(summary)).toEqual([
      'GET me Bearer access-1',
      'POST auth/refresh -',
    ]);
    expect(authSessionStore.getSession()).toBe(null);
  });

  it('PBI-5: two expired requests at once share one refresh', async () => {
    authSessionStore.set(tokens('access-1'));
    handle = (config) => {
      if (config.url === 'auth/refresh') {
        return { status: 200, data: tokens('access-2') };
      }
      return header(config, 'Authorization') === 'Bearer access-2'
        ? { status: 200, data: USER }
        : authError('AUTH_TOKEN_EXPIRED');
    };
    const api = new ApiService();

    const results = await Promise.all([api.get(['me']), api.get(['me'])]);

    expect(results).toEqual([USER, USER]);
    expect(calls.filter((call) => call.url === 'auth/refresh')).toHaveLength(1);
    expect(calls).toHaveLength(5);
  });

  it('PBI-4: does not refresh after 401 AUTH_TOKEN_INVALID', async () => {
    authSessionStore.set(tokens('access-1'));
    handle = () => authError('AUTH_TOKEN_INVALID');

    const error = await caught(new ApiService().get(['me']));

    expect(error.response?.status).toBe(401);
    expect(calls.map(summary)).toEqual(['GET me Bearer access-1']);
  });

  it('PBI-4: does not refresh when AUTH_TOKEN_EXPIRED comes with a status other than 401', async () => {
    authSessionStore.set(tokens('access-1'));
    handle = () => authError('AUTH_TOKEN_EXPIRED', 403);

    const error = await caught(new ApiService().get(['me']));

    expect(error.response?.status).toBe(403);
    expect(calls.map(summary)).toEqual(['GET me Bearer access-1']);
  });

  it('PBI-5: does not refresh when the 401 body is not an auth error', async () => {
    authSessionStore.set(tokens('access-1'));
    handle = () => ({ status: 401, data: 'Unauthorized' });

    await caught(new ApiService().get(['me']));

    expect(calls.map(summary)).toEqual(['GET me Bearer access-1']);
  });

  it('PBI-5: does not retry a request to auth/refresh itself', async () => {
    authSessionStore.set(tokens('access-1'));
    handle = () => authError('AUTH_TOKEN_EXPIRED');

    await caught(new ApiService().post(['auth/refresh']));

    expect(calls.map(summary)).toEqual(['POST auth/refresh Bearer access-1']);
  });
});
