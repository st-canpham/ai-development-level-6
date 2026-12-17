import axios, {
  AxiosError,
  AxiosHeaders,
  type AxiosAdapter,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from 'axios';
import type { TokenPairResponse, UserProfile } from '@travel/shared';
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
import { AuthService } from './auth.service';
import { authSessionStore } from './auth-session.store';

// Characterization tests (OpenSpec auth, archived change
// add-guest-and-google-sign-in) for the web session use cases.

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

const GUEST: UserProfile = {
  id: '00000000-0000-4000-8000-0000000000a1',
  role: 'guest',
  email: null,
  displayName: null,
  avatarUrl: null,
};

const USER: UserProfile = {
  id: GUEST.id,
  role: 'user',
  email: 'an@example.com',
  displayName: 'An Nguyen',
  avatarUrl: 'https://lh3.googleusercontent.com/a/an.png',
};

const tokens = (accessToken: string, user: UserProfile): TokenPairResponse => ({
  accessToken,
  accessTokenExpiresIn: 900,
  refreshTokenExpiresAt: '2026-01-31T00:00:00.000Z',
  user,
});

const calls: InternalAxiosRequestConfig[] = [];
let handle: (config: InternalAxiosRequestConfig) => Reply;

// Stands in for the network: records every request axios sends and answers
// with `handle`; non-2xx answers reject like axios' own adapters do.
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

const header = (config: InternalAxiosRequestConfig, name: string) =>
  AxiosHeaders.from(config.headers).get(name);

/** Method, full URL, body and the auth-related headers of a request. */
const describeCall = (config: InternalAxiosRequestConfig) => ({
  method: config.method,
  url: `${config.baseURL}/${config.url}`,
  data: config.data,
  withCredentials: config.withCredentials,
  authClient: header(config, 'X-Auth-Client'),
  authorization: header(config, 'Authorization') ?? null,
});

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
  vi.stubGlobal('navigator', {});
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('PBI-1 AuthService.startGuest', () => {
  it('PBI-1: posts {} to /auth/guest as the web client and stores the guest session', async () => {
    handle = () => ({ status: 201, data: tokens('guest-access', GUEST) });

    const user = await new AuthService().startGuest();

    expect(user).toEqual(GUEST);
    expect(calls.map(describeCall)).toEqual([
      {
        method: 'post',
        url: 'http://api.test/auth/guest',
        data: '{}',
        withCredentials: true,
        authClient: 'web',
        authorization: null,
      },
    ]);
    expect(authSessionStore.getSession()).toEqual({
      accessToken: 'guest-access',
      user: GUEST,
    });
  });
});

describe('PBI-2 AuthService.signInWithGoogle', () => {
  it('PBI-2: posts the ID token to /auth/google without a Bearer header when signed out', async () => {
    handle = () => ({ status: 200, data: tokens('user-access', USER) });

    const user = await new AuthService().signInWithGoogle('fake.id-token');

    expect(user).toEqual(USER);
    expect(calls.map(describeCall)).toEqual([
      {
        method: 'post',
        url: 'http://api.test/auth/google',
        data: '{"idToken":"fake.id-token"}',
        withCredentials: true,
        authClient: 'web',
        authorization: null,
      },
    ]);
    expect(authSessionStore.getSession()).toEqual({
      accessToken: 'user-access',
      user: USER,
    });
  });

  it('PBI-2: a 401 GOOGLE_TOKEN_INVALID rejects and keeps the caller signed out', async () => {
    handle = () => ({
      status: 401,
      data: {
        statusCode: 401,
        code: 'GOOGLE_TOKEN_INVALID',
        message: 'Invalid Google ID token',
      },
    });

    const error = await caught(
      new AuthService().signInWithGoogle('fake.not-json'),
    );

    expect(error.response?.status).toBe(401);
    expect(calls).toHaveLength(1);
    expect(authSessionStore.getSession()).toBe(null);
  });
});

describe('PBI-3 guest to account', () => {
  it('PBI-3: sends the guest access token as Bearer so the API moves the guest data', async () => {
    authSessionStore.set(tokens('guest-access', GUEST));
    handle = () => ({ status: 200, data: tokens('user-access', USER) });

    const user = await new AuthService().signInWithGoogle('fake.id-token');

    expect(user).toEqual(USER);
    expect(describeCall(calls[0]).authorization).toBe('Bearer guest-access');
    expect(authSessionStore.getSession()).toEqual({
      accessToken: 'user-access',
      user: USER,
    });
  });
});

describe('PBI-4 AuthService.me', () => {
  it('PBI-4: gets /me with the stored access token', async () => {
    authSessionStore.set(tokens('user-access', USER));
    handle = () => ({ status: 200, data: USER });

    const profile = await new AuthService().me();

    expect(profile).toEqual(USER);
    expect(calls.map(describeCall)).toEqual([
      {
        method: 'get',
        url: 'http://api.test/me',
        data: undefined,
        withCredentials: true,
        authClient: 'web',
        authorization: 'Bearer user-access',
      },
    ]);
  });
});

describe('PBI-5 AuthService.restore', () => {
  it('PBI-5: restores the session from the refresh cookie', async () => {
    handle = () => ({ status: 200, data: tokens('user-access', USER) });

    const user = await new AuthService().restore();

    expect(user).toEqual(USER);
    expect(calls.map(describeCall)).toEqual([
      {
        method: 'post',
        url: 'http://api.test/auth/refresh',
        data: '{}',
        withCredentials: true,
        authClient: 'web',
        authorization: null,
      },
    ]);
    expect(authSessionStore.getAccessToken()).toBe('user-access');
  });

  it('PBI-5: answers null when the refresh is rejected with 401', async () => {
    handle = () => ({
      status: 401,
      data: {
        statusCode: 401,
        code: 'REFRESH_TOKEN_INVALID',
        message: 'Invalid refresh token',
      },
    });

    const user = await new AuthService().restore();

    expect(user).toBe(null);
    expect(authSessionStore.getSession()).toBe(null);
  });

  it('PBI-5: rethrows a refresh failure other than 401', async () => {
    handle = () => ({ status: 500, data: { statusCode: 500 } });

    const error = await caught(new AuthService().restore());

    expect(error.response?.status).toBe(500);
    expect(authSessionStore.getSession()).toBe(null);
  });
});

describe('PBI-6 AuthService.signOut', () => {
  it('PBI-6: posts {} to /auth/logout with the cookie and clears the session', async () => {
    authSessionStore.set(tokens('user-access', USER));
    handle = () => ({ status: 204 });

    await new AuthService().signOut();

    expect(calls.map(describeCall)).toEqual([
      {
        method: 'post',
        url: 'http://api.test/auth/logout',
        data: '{}',
        withCredentials: true,
        authClient: 'web',
        authorization: 'Bearer user-access',
      },
    ]);
    expect(authSessionStore.getSession()).toBe(null);
  });

  it('PBI-6: clears the session even when the logout request fails', async () => {
    authSessionStore.set(tokens('user-access', USER));
    handle = () => ({ status: 500, data: { statusCode: 500 } });

    const error = await caught(new AuthService().signOut());

    expect(error.response?.status).toBe(500);
    expect(authSessionStore.getSession()).toBe(null);
  });
});
