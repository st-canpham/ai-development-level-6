import type { TokenPairResponse } from '@travel/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Characterization tests (OpenSpec auth, archived change
// add-guest-and-google-sign-in): the web keeps the access token only in memory.

const GUEST_TOKENS: TokenPairResponse = {
  accessToken: 'guest-access-1',
  accessTokenExpiresIn: 900,
  refreshToken: 'refresh-must-not-be-kept',
  refreshTokenExpiresAt: '2026-01-31T00:00:00.000Z',
  user: {
    id: '00000000-0000-4000-8000-000000000001',
    role: 'guest',
    email: null,
    displayName: null,
    avatarUrl: null,
  },
};

const USER_TOKENS: TokenPairResponse = {
  accessToken: 'user-access-2',
  accessTokenExpiresIn: 900,
  refreshTokenExpiresAt: '2026-02-09T00:00:00.000Z',
  user: {
    id: '00000000-0000-4000-8000-000000000001',
    role: 'user',
    email: 'an@example.com',
    displayName: 'An Nguyen',
    avatarUrl: 'https://lh3.googleusercontent.com/a/an.png',
  },
};

// A fresh singleton per test: the store is module state.
const loadStore = async () =>
  (await import('./auth-session.store')).authSessionStore;

const storageSpy = () => ({
  getItem: vi.fn(() => null),
  setItem: vi.fn(),
  removeItem: vi.fn(),
  clear: vi.fn(),
});

describe('REQ-13-5 auth session store keeps the access token in memory', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('REQ-13-5: starts with no session and no access token', async () => {
    const store = await loadStore();

    expect(store.getSession()).toBe(null);
    expect(store.getAccessToken()).toBe(null);
  });

  it('REQ-13-1: keeps only the access token and user of a guest token pair', async () => {
    const store = await loadStore();

    store.set(GUEST_TOKENS);

    expect(store.getSession()).toEqual({
      accessToken: 'guest-access-1',
      user: GUEST_TOKENS.user,
    });
    expect(store.getAccessToken()).toBe('guest-access-1');
  });

  it('REQ-13-5: replaces the session with the newer token pair', async () => {
    const store = await loadStore();

    store.set(GUEST_TOKENS);
    store.set(USER_TOKENS);

    expect(store.getSession()).toEqual({
      accessToken: 'user-access-2',
      user: USER_TOKENS.user,
    });
    expect(store.getAccessToken()).toBe('user-access-2');
  });

  it('REQ-13-5: never writes tokens to localStorage, sessionStorage or document.cookie', async () => {
    const localStorage = storageSpy();
    const sessionStorage = storageSpy();
    const cookieWrites: string[] = [];
    const document = {
      get cookie() {
        return '';
      },
      set cookie(value: string) {
        cookieWrites.push(value);
      },
    };
    vi.stubGlobal('localStorage', localStorage);
    vi.stubGlobal('sessionStorage', sessionStorage);
    vi.stubGlobal('document', document);
    const store = await loadStore();

    store.set(GUEST_TOKENS);
    store.set(USER_TOKENS);
    store.clear();

    expect(localStorage.setItem).not.toHaveBeenCalled();
    expect(sessionStorage.setItem).not.toHaveBeenCalled();
    expect(cookieWrites).toEqual([]);
  });

  it('REQ-13-6: clear removes the session and the access token', async () => {
    const store = await loadStore();
    store.set(USER_TOKENS);

    store.clear();

    expect(store.getSession()).toBe(null);
    expect(store.getAccessToken()).toBe(null);
  });

  it('REQ-13-5: notifies subscribers on every set and on a clear that ends a session', async () => {
    const store = await loadStore();
    const listener = vi.fn();
    store.subscribe(listener);

    store.set(GUEST_TOKENS);
    store.set(USER_TOKENS);
    store.clear();

    expect(listener).toHaveBeenCalledTimes(3);
  });

  it('REQ-13-6: a clear without a session notifies nobody', async () => {
    const store = await loadStore();
    const listener = vi.fn();
    store.subscribe(listener);

    store.clear();

    expect(listener).toHaveBeenCalledTimes(0);
    expect(store.getSession()).toBe(null);
  });

  it('REQ-13-5: an unsubscribed listener is not notified again', async () => {
    const store = await loadStore();
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);

    store.set(GUEST_TOKENS);
    unsubscribe();
    store.set(USER_TOKENS);

    expect(listener).toHaveBeenCalledTimes(1);
  });
});
