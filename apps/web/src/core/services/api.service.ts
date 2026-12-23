import axios, { AxiosError, AxiosInstance, AxiosResponse } from 'axios';
import {
  AUTH_CLIENT_HEADER,
  AUTH_CLIENT_WEB,
  AuthErrorResponseSchema,
  type TokenPairResponse,
} from '@travel/shared';
import { ENDPOINT } from '@config/endpoint';
import { environment } from '@config/environment';
import { authSessionStore } from './auth-session.store';

declare module 'axios' {
  interface AxiosRequestConfig {
    /** Set on the one retry after a refresh, so a request is retried once. */
    isAuthRetry?: boolean;
  }
}

const REFRESH_LOCK = 'travel-auth-refresh';

// Every request carries `X-Auth-Client: web` (the refresh token travels only
// in the API's HttpOnly cookie) and sends that cookie (`withCredentials`).
const createClient = (): AxiosInstance =>
  axios.create({
    baseURL: environment.apiBaseUrl,
    withCredentials: true,
    headers: {
      'Content-Type': 'application/json',
      [AUTH_CLIENT_HEADER]: AUTH_CLIENT_WEB,
    },
  });

const isAccessTokenExpired = (error: AxiosError): boolean => {
  if (error.response?.status !== 401) {
    return false;
  }
  const body = AuthErrorResponseSchema.safeParse(error.response.data);
  return body.success && body.data.code === 'AUTH_TOKEN_EXPIRED';
};

const requestRefresh = async (): Promise<TokenPairResponse> => {
  try {
    const response = await createClient().post<TokenPairResponse>(
      ENDPOINT.auth.refresh,
      {},
    );
    authSessionStore.set(response.data);
    return response.data;
  } catch (error) {
    authSessionStore.clear();
    throw error;
  }
};

// Other tabs share the refresh cookie: the Web Lock makes them refresh one
// after another, so each one sends the latest (already rotated) cookie.
const withRefreshLock = (
  task: () => Promise<TokenPairResponse>,
): Promise<TokenPairResponse> =>
  typeof navigator !== 'undefined' && navigator.locks
    ? navigator.locks.request(REFRESH_LOCK, task)
    : task();

let refreshInFlight: Promise<TokenPairResponse> | null = null;

/**
 * `POST /auth/refresh` with the refresh cookie; stores the new access token, or
 * clears the session when it fails. Parallel callers share one request: the API
 * ends a session when a rotated refresh token is presented again.
 */
export const refreshSession = (): Promise<TokenPairResponse> => {
  refreshInFlight ??= withRefreshLock(requestRefresh).finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
};

// Ported from the team boilerplate, plus the auth header and one retry after
// a refresh on `401 AUTH_TOKEN_EXPIRED`.
export class ApiService {
  axiosInstance: AxiosInstance;

  constructor() {
    this.axiosInstance = createClient();
    this._setInterceptors();
  }

  createURL(uri: (string | object)[]) {
    if (typeof uri[uri.length - 1] !== 'string') {
      const paramsUrl = uri.pop() as Record<string, string>;
      let url = uri.join('/');
      Object.keys(paramsUrl).forEach((key) => {
        url = url.replace(`:${key}`, paramsUrl[key]);
      });
      return url;
    }
    return uri.join('/');
  }

  async get<T>(uri: (string | object)[], params = {}, moreConfigs = {}) {
    const response = await this.axiosInstance.get<T>(this.createURL(uri), {
      params,
      ...moreConfigs,
    });
    return response.data;
  }

  async post<T>(uri: (string | object)[], data = {}, moreConfigs = {}) {
    const response = await this.axiosInstance.post<T>(
      this.createURL(uri),
      data,
      moreConfigs,
    );
    return response.data;
  }

  async put<T>(uri: (string | object)[], data = {}, moreConfigs = {}) {
    const response = await this.axiosInstance.put<T>(
      this.createURL(uri),
      data,
      moreConfigs,
    );
    return response.data;
  }

  async patch<T>(uri: (string | object)[], data = {}, moreConfigs = {}) {
    const response = await this.axiosInstance.patch<T>(
      this.createURL(uri),
      data,
      moreConfigs,
    );
    return response.data;
  }

  async delete<T>(uri: (string | object)[], moreConfigs = {}) {
    const response = await this.axiosInstance.delete<T>(
      this.createURL(uri),
      moreConfigs,
    );
    return response.data;
  }

  private _setInterceptors() {
    this.axiosInstance.interceptors.request.use((config) => {
      const accessToken = authSessionStore.getAccessToken();
      if (accessToken) {
        config.headers.set('Authorization', `Bearer ${accessToken}`);
      }
      return config;
    });
    this.axiosInstance.interceptors.response.use(
      (response: AxiosResponse) => response,
      async (error: AxiosError) => {
        const config = error.config;
        if (
          !config ||
          config.isAuthRetry ||
          config.url === ENDPOINT.auth.refresh ||
          !isAccessTokenExpired(error)
        ) {
          throw error;
        }
        try {
          await refreshSession();
        } catch {
          throw error;
        }
        return this.axiosInstance.request({ ...config, isAuthRetry: true });
      },
    );
  }
}
