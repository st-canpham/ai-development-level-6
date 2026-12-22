import type { Locator, Page, Request, Response } from '@playwright/test';
import { expect, test, VIETMAP_STYLE_URL } from './support/fixtures';

// OpenSpec change switch-map-to-vietmap (PBI-41): the `/map` page. Locale
// vi-VN. The web build has the tilemap key `e2e-tilemap-key`; the fixtures
// answer the VietMap style URL with an empty style, so VietMap is never called.

const PAGE_TITLE = 'Bản đồ';
const MAP_REGION = 'Bản đồ';
const USER_LOCATION = 'Vị trí của bạn';
const LOAD_ERROR = 'Không tải được bản đồ. Vui lòng thử lại.';
const VIETMAP_HOST = 'maps.vietmap.vn';

/** Ha Noi, the position of the spec scenarios (REQ-41-5, REQ-41-7). */
const HA_NOI = { latitude: 21.0285, longitude: 105.8542 };
const POSITION_TEXTS = ['21.0285', '105.8542'];
/** How far the centre of the marker may be from the centre of the map. */
const MAX_CENTRE_OFFSET_PX = 4;

const mapRegion = (page: Page): Locator =>
  page.getByRole('region', { name: MAP_REGION, exact: true });

const positionMarker = (page: Page): Locator =>
  page.getByRole('img', { name: USER_LOCATION, exact: true });

// Next.js has its own, empty `alert` element (route announcer), so our alerts
// are found by role plus text.
const loadAlert = (page: Page): Locator =>
  page.getByRole('alert').filter({ hasText: LOAD_ERROR });

/** Every alert that says something, whatever it says. */
const shownAlerts = (page: Page): Locator =>
  page.getByRole('alert').filter({ hasText: /\S/ });

const isStyleUrl = (url: URL): boolean => url.href === VIETMAP_STYLE_URL;

/** The URLs the page requests from VietMap, in order (filled while it runs). */
const recordVietmapUrls = (page: Page): string[] => {
  const urls: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).hostname === VIETMAP_HOST) {
      urls.push(request.url());
    }
  });
  return urls;
};

const unique = <T>(values: T[]): T[] => [...new Set(values)];

/** A response of the API call `method path` (CORS preflights excluded). */
const isApiCall =
  (path: string, method = 'POST') =>
  (response: Response): boolean =>
    new URL(response.url()).pathname === path &&
    response.request().method() === method;

const holdsPosition = (text: string): boolean =>
  POSITION_TEXTS.some((position) => text.includes(position));

/** Distance on each axis between the centres of two visible elements. */
const centreOffset = async (
  first: Locator,
  second: Locator,
): Promise<{ x: number; y: number }> => {
  const [a, b] = await Promise.all([first.boundingBox(), second.boundingBox()]);
  if (a === null || b === null) {
    return { x: Number.POSITIVE_INFINITY, y: Number.POSITIVE_INFINITY };
  }
  return {
    x: Math.abs(a.x + a.width / 2 - (b.x + b.width / 2)),
    y: Math.abs(a.y + a.height / 2 - (b.y + b.height / 2)),
  };
};

/** What the browser itself answers to a position request on this page. */
const askBrowserForPosition = (page: Page): Promise<string> =>
  page.evaluate(
    () =>
      new Promise<string>((resolve) => {
        navigator.geolocation.getCurrentPosition(
          () => resolve('position'),
          (error) => resolve(`error ${error.code}`),
          { timeout: 10_000 },
        );
      }),
  );

test.describe('REQ-41-1 REQ-41-3 viewing the map', () => {
  test('REQ-41-1: /map requests the VietMap style with the tilemap key, is busy until it answers, then ready', async ({
    page,
  }) => {
    const vietmapUrls = recordVietmapUrls(page);
    // Holds the style request, then hands it to the fixtures (200, empty
    // style): the map is seen while it loads and after.
    let answerStyle: () => void = () => undefined;
    const styleMayAnswer = new Promise<void>((resolve) => {
      answerStyle = resolve;
    });
    await page.route(isStyleUrl, async (route) => {
      await styleMayAnswer;
      await route.fallback();
    });

    await page.goto('/map');

    await expect(
      page.getByRole('heading', { level: 1, name: PAGE_TITLE, exact: true }),
    ).toBeVisible();
    await expect
      .poll(() => unique(vietmapUrls))
      .toEqual([
        'https://maps.vietmap.vn/maps/styles/tm/style.json?apikey=e2e-tilemap-key',
      ]);
    await expect(mapRegion(page)).toHaveAttribute('aria-busy', 'true');
    await expect(loadAlert(page)).toHaveCount(0);

    answerStyle();

    await expect(mapRegion(page)).toHaveAttribute('aria-busy', 'false');
    await expect(page.getByText(LOAD_ERROR)).toHaveCount(0);
    await expect(shownAlerts(page)).toHaveCount(0);
    // An empty style needs nothing else from VietMap.
    expect(unique(vietmapUrls)).toEqual([VIETMAP_STYLE_URL]);
  });

  test('REQ-41-3: a style request answered 401 with an empty body shows the load alert', async ({
    page,
  }) => {
    const styleStatuses: number[] = [];
    page.on('response', (response) => {
      if (response.url() === VIETMAP_STYLE_URL) {
        styleStatuses.push(response.status());
      }
    });
    // A page route wins over the context route of the fixtures.
    await page.route(isStyleUrl, (route) =>
      route.fulfill({ status: 401, body: '' }),
    );

    await page.goto('/map');

    await expect(loadAlert(page)).toBeVisible();
    await expect(loadAlert(page)).toHaveText(LOAD_ERROR);
    await expect(mapRegion(page)).toHaveAttribute('aria-busy', 'false');
    expect(unique(styleStatuses)).toEqual([401]);
  });
});

test.describe('REQ-41-5 REQ-41-6 REQ-41-7 going to my position', () => {
  test.describe('position allowed in Ha Noi', () => {
    test.use({ geolocation: HA_NOI, permissions: ['geolocation'] });

    test('REQ-41-5 REQ-41-7: the map centres on 21.0285, 105.8542 with the marker, and the position stays in the browser', async ({
      page,
      context,
    }) => {
      const requests: Request[] = [];
      page.on('request', (request) => requests.push(request));

      // The session restore every page makes: it gives the api origin and
      // proves that api requests are recorded.
      const [refresh] = await Promise.all([
        page.waitForResponse(isApiCall('/auth/refresh')),
        page.goto('/map'),
      ]);
      const apiOrigin = new URL(refresh.url()).origin;

      // REQ-41-5: the marker is shown, in the centre of the map.
      await expect(positionMarker(page)).toBeVisible();
      await expect(positionMarker(page)).toHaveCount(1);
      await expect(mapRegion(page)).toHaveAttribute('aria-busy', 'false');
      await expect(async () => {
        const offset = await centreOffset(
          positionMarker(page),
          mapRegion(page),
        );
        expect(offset.x).toBeLessThanOrEqual(MAX_CENTRE_OFFSET_PX);
        expect(offset.y).toBeLessThanOrEqual(MAX_CENTRE_OFFSET_PX);
      }).toPass({ timeout: 5_000 });
      await expect(shownAlerts(page)).toHaveCount(0);

      // REQ-41-7: checked only now, with the position known to the page.
      await page.waitForLoadState('networkidle');
      const apiRequests = requests.filter(
        (request) => new URL(request.url()).origin === apiOrigin,
      );
      expect(apiRequests.map((request) => request.url())).toContain(
        refresh.url(),
      );
      expect(
        apiRequests
          .filter(
            (request) =>
              holdsPosition(request.url()) ||
              holdsPosition(request.postData() ?? ''),
          )
          .map((request) => `${request.method()} ${request.url()}`),
      ).toEqual([]);
      const stored = await page.evaluate(() => ({
        localStorage: JSON.stringify(Object.entries(window.localStorage)),
        sessionStorage: JSON.stringify(Object.entries(window.sessionStorage)),
        documentCookie: document.cookie,
      }));
      const cookies = await context.cookies();
      expect(
        Object.entries({
          ...stored,
          // Also the HttpOnly cookies, which `document.cookie` does not show.
          contextCookies: JSON.stringify(
            cookies.map(({ name, value }) => [name, value]),
          ),
        })
          .filter(([, value]) => holdsPosition(value))
          .map(([place]) => place),
      ).toEqual([]);
    });
  });

  test('REQ-41-6: without the position permission the map is ready, with no marker and no alert', async ({
    page,
  }) => {
    await page.goto('/map');

    await expect(mapRegion(page)).toHaveAttribute('aria-busy', 'false');
    // The default context gives no permission: the browser refuses at once
    // (error code 1, permission denied), so the page has its answer by now.
    expect(await askBrowserForPosition(page)).toBe('error 1');
    await expect(positionMarker(page)).toHaveCount(0);
    await expect(loadAlert(page)).toHaveCount(0);
    await expect(shownAlerts(page)).toHaveCount(0);
    await expect(mapRegion(page)).toHaveAttribute('aria-busy', 'false');
  });
});
