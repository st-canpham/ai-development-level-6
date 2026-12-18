import type { Page, Response } from '@playwright/test';
import {
  expect,
  FAKE_GOOGLE_BUTTON_NAME,
  newGoogleIdentity,
  signInWithGoogle,
  test,
} from './support/fixtures';

// Characterization tests (OpenSpec auth, archived change
// add-guest-and-google-sign-in) for the web sign-in flow. Locale vi-VN.

const ACCOUNT_BUTTON = 'Tài khoản';
const SIGN_OUT = 'Đăng xuất';
const SIGN_IN_ERROR = 'Không đăng nhập được bằng Google. Vui lòng thử lại.';
const SAVE_BANNER_TITLE = 'Đăng nhập để lưu';
const SAVE_BANNER_DESC =
  'Bạn đang dùng chế độ khách. Đăng nhập bằng Google để giữ dữ liệu và dùng trên mọi thiết bị.';
const DISMISS = 'Đóng';

interface TokenPairBody {
  refreshToken?: string;
  accessTokenExpiresIn: number;
  user: {
    id: string;
    role: string;
    email: string | null;
    displayName: string | null;
    avatarUrl: string | null;
  };
}

/** A response of the API call `method path` (CORS preflights excluded). */
const isApiCall =
  (path: string, method = 'POST') =>
  (response: Response): boolean =>
    new URL(response.url()).pathname === path &&
    response.request().method() === method;

const accountButton = (page: Page) =>
  page.getByRole('button', { name: ACCOUNT_BUTTON });

const googleButton = (page: Page) =>
  page.getByRole('button', { name: FAKE_GOOGLE_BUTTON_NAME });

/** Opens `/` and returns the session restore call the app makes on load. */
const openHome = async (page: Page) => {
  const [refresh] = await Promise.all([
    page.waitForResponse(isApiCall('/auth/refresh')),
    page.goto('/'),
  ]);
  return { refresh, apiOrigin: new URL(refresh.url()).origin };
};

const reload = async (page: Page): Promise<Response> => {
  const [refresh] = await Promise.all([
    page.waitForResponse(isApiCall('/auth/refresh')),
    page.reload(),
  ]);
  return refresh;
};

/**
 * Starts a guest session the way a first owning action will (the web creates
 * the guest only then, from #15 on): `POST /auth/guest` as the web client
 * sets the refresh cookie in the browser, and a reload restores the session.
 */
const startGuest = async (page: Page, apiOrigin: string) => {
  const response = await page.request.post(`${apiOrigin}/auth/guest`, {
    headers: { 'X-Auth-Client': 'web' },
  });
  expect(response.status()).toBe(201);
  const body = (await response.json()) as TokenPairBody;
  const refresh = await reload(page);
  expect(refresh.status()).toBe(200);
  return body;
};

const signIn = async (
  page: Page,
  identity: ReturnType<typeof newGoogleIdentity>,
): Promise<Response> => {
  const [response] = await Promise.all([
    page.waitForResponse(isApiCall('/auth/google')),
    signInWithGoogle(page, identity),
  ]);
  return response;
};

test.describe('REQ-13-1 guest session', () => {
  test('REQ-13-1: a first visit is signed out and creates no guest on page load', async ({
    page,
  }) => {
    const guestCalls: string[] = [];
    page.on('request', (request) => {
      if (new URL(request.url()).pathname === '/auth/guest') {
        guestCalls.push(request.method());
      }
    });

    const { refresh } = await openHome(page);

    expect(refresh.status()).toBe(401);
    expect(await refresh.json()).toMatchObject({
      code: 'REFRESH_TOKEN_INVALID',
    });
    await expect(googleButton(page)).toBeVisible();
    await expect(accountButton(page)).toHaveCount(0);
    await expect(page.getByText(SAVE_BANNER_TITLE)).toHaveCount(0);
    expect(guestCalls).toEqual([]);
  });

  test('REQ-13-1: a guest session shows the save prompt and the sign-in button', async ({
    page,
  }) => {
    const { apiOrigin } = await openHome(page);

    const guest = await startGuest(page, apiOrigin);

    expect(guest.refreshToken).toBeUndefined();
    expect(guest.accessTokenExpiresIn).toBe(900);
    expect(guest.user).toEqual({
      id: expect.stringMatching(/^[0-9a-f-]{36}$/),
      role: 'guest',
      email: null,
      displayName: null,
      avatarUrl: null,
    });
    const banner = page.getByRole('alert').filter({
      hasText: SAVE_BANNER_TITLE,
    });
    await expect(banner).toBeVisible();
    await expect(banner).toContainText(SAVE_BANNER_DESC);
    await expect(googleButton(page)).toBeVisible();
    await expect(accountButton(page)).toHaveCount(0);

    await banner.getByRole('button', { name: DISMISS }).click();

    await expect(banner).toHaveCount(0);
  });
});

test.describe('REQ-13-2 REQ-13-3 Google sign-in', () => {
  test('REQ-13-3: signing in from a guest session shows the account and keeps the guest id', async ({
    page,
  }) => {
    const identity = newGoogleIdentity();
    const { apiOrigin } = await openHome(page);
    const guest = await startGuest(page, apiOrigin);

    const google = await signIn(page, identity);

    expect(google.status()).toBe(200);
    expect(google.request().headers()['authorization']).toMatch(/^Bearer .+/);
    expect(((await google.json()) as TokenPairBody).user).toEqual({
      id: guest.user.id,
      role: 'user',
      email: identity.email,
      displayName: 'E2E Tester',
      avatarUrl: null,
    });
    await expect(accountButton(page)).toBeVisible();
    await expect(accountButton(page)).toHaveText('ET');
    await expect(googleButton(page)).toHaveCount(0);
    await expect(page.getByText(SAVE_BANNER_TITLE)).toHaveCount(0);

    await accountButton(page).click();

    const menu = page.getByRole('menu');
    await expect(menu).toContainText('E2E Tester');
    await expect(menu).toContainText(identity.email);
    await expect(page.getByRole('menuitem', { name: SIGN_OUT })).toBeVisible();
  });

  test('REQ-13-2: signing in again with the same Google account reuses the user', async ({
    page,
  }) => {
    const identity = newGoogleIdentity({ name: 'An Nguyen' });
    await openHome(page);
    const first = await signIn(page, identity);
    expect(first.status()).toBe(200);
    expect(first.request().headers()['authorization']).toBeUndefined();
    const firstUser = ((await first.json()) as TokenPairBody).user;
    expect(firstUser.role).toBe('user');
    await accountButton(page).click();
    await page.getByRole('menuitem', { name: SIGN_OUT }).click();
    await expect(googleButton(page)).toBeVisible();

    const second = await signIn(page, { ...identity, name: 'An N.' });

    expect(second.status()).toBe(200);
    expect(((await second.json()) as TokenPairBody).user).toEqual({
      ...firstUser,
      displayName: 'An N.',
    });
    await accountButton(page).click();
    await expect(page.getByRole('menu')).toContainText('An N.');
  });

  test('REQ-13-2: an invalid Google token shows the error notice and stays signed out', async ({
    page,
  }) => {
    await openHome(page);
    await page.evaluate(() => {
      (window as unknown as { __e2eGoogleIdToken: string }).__e2eGoogleIdToken =
        'fake.not-json';
    });

    const [google] = await Promise.all([
      page.waitForResponse(isApiCall('/auth/google')),
      googleButton(page).click(),
    ]);

    expect(google.status()).toBe(401);
    expect(await google.json()).toMatchObject({
      code: 'GOOGLE_TOKEN_INVALID',
    });
    const notice = page.getByRole('alert').filter({ hasText: SIGN_IN_ERROR });
    await expect(notice).toBeVisible();
    await expect(accountButton(page)).toHaveCount(0);
    await expect(googleButton(page)).toBeVisible();

    await notice.getByRole('button', { name: DISMISS }).click();

    await expect(notice).toHaveCount(0);
  });

  test('REQ-13-2: a Google account with an unverified email shows the error notice', async ({
    page,
  }) => {
    await openHome(page);

    const google = await signIn(
      page,
      newGoogleIdentity({ emailVerified: false }),
    );

    expect(google.status()).toBe(401);
    expect(await google.json()).toMatchObject({
      code: 'GOOGLE_EMAIL_NOT_VERIFIED',
    });
    await expect(
      page.getByRole('alert').filter({ hasText: SIGN_IN_ERROR }),
    ).toBeVisible();
    await expect(accountButton(page)).toHaveCount(0);
  });
});

test.describe('REQ-13-5 session survives a reload', () => {
  test('REQ-13-5: a reload restores the signed-in user from the HttpOnly refresh cookie', async ({
    page,
    context,
  }) => {
    const identity = newGoogleIdentity();
    const { apiOrigin } = await openHome(page);
    const google = await signIn(page, identity);
    const user = ((await google.json()) as TokenPairBody).user;
    await expect(accountButton(page)).toBeVisible();

    const refresh = await reload(page);

    expect(refresh.status()).toBe(200);
    const body = (await refresh.json()) as TokenPairBody;
    expect(body.refreshToken).toBeUndefined();
    expect(body.user).toEqual(user);
    await expect(accountButton(page)).toBeVisible();
    await expect(googleButton(page)).toHaveCount(0);
    expect(await page.evaluate(() => document.cookie)).not.toContain(
      'refresh_token',
    );
    const cookie = (await context.cookies(`${apiOrigin}/auth`)).find(
      ({ name }) => name === 'refresh_token',
    );
    expect(cookie).toMatchObject({
      httpOnly: true,
      sameSite: 'Lax',
      path: '/auth',
    });
  });
});

test.describe('REQ-13-6 sign-out', () => {
  test('REQ-13-6: signing out from the menu ends the session, also after a reload', async ({
    page,
    context,
  }) => {
    const { apiOrigin } = await openHome(page);
    await signIn(page, newGoogleIdentity());
    await accountButton(page).click();

    const [logout] = await Promise.all([
      page.waitForResponse(isApiCall('/auth/logout')),
      page.getByRole('menuitem', { name: SIGN_OUT }).click(),
    ]);

    expect(logout.status()).toBe(204);
    await expect(accountButton(page)).toHaveCount(0);
    await expect(googleButton(page)).toBeVisible();
    const cookies = await context.cookies(`${apiOrigin}/auth`);
    expect(cookies.map(({ name }) => name)).not.toContain('refresh_token');

    const refresh = await reload(page);

    expect(refresh.status()).toBe(401);
    await expect(googleButton(page)).toBeVisible();
    await expect(accountButton(page)).toHaveCount(0);
  });
});
