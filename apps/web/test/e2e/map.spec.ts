import type { Locator, Page, Request, Response } from '@playwright/test';
import { expect, test, VIETMAP_STYLE_URL } from './support/fixtures';

// OpenSpec change switch-map-to-vietmap (PBI-41): the `/map` page. Locale
// vi-VN. The web build has the tilemap key `e2e-tilemap-key`; the fixtures
// answer the VietMap raster style URL with an empty style, and the two failure
// tests answer the style (and its tiles) themselves, so VietMap is never
// called.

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

/**
 * Tile URLs of the style below, as in the real raster style: PNG tiles on the
 * VietMap host, with the tilemap key.
 */
const TILE_URL_TEMPLATE =
  'https://maps.vietmap.vn/tm/{z}/{x}/{y}@2x.png?apikey=e2e-tilemap-key';
const TILE_URL_PATTERN =
  /^https:\/\/maps\.vietmap\.vn\/tm\/\d+\/\d+\/\d+@2x\.png\?apikey=e2e-tilemap-key$/;
/**
 * The tile under the centre of the Vietnam overview (16.0, 106.0, zoom 5).
 * Tiles of 256 px are requested one zoom level deeper than the zoom of the
 * map, which counts in tiles of 512 px: level 6, not 5.
 */
const OVERVIEW_CENTRE_TILE_URL =
  'https://maps.vietmap.vn/tm/6/50/29@2x.png?apikey=e2e-tilemap-key';

/**
 * Shaped like the real raster style: one raster source of 256 px tiles whose
 * URLs carry the key, and one raster layer that draws it (the map requests
 * tiles only for a source that a layer uses).
 */
const STYLE_WITH_TILES = {
  version: 8,
  sources: {
    'vietmap-raster': {
      type: 'raster',
      tiles: [TILE_URL_TEMPLATE],
      tileSize: 256,
    },
  },
  layers: [{ id: 'vietmap-raster', type: 'raster', source: 'vietmap-raster' }],
};

const isTileUrl = (url: URL): boolean => TILE_URL_PATTERN.test(url.href);

/**
 * What VietMap answers to a tile request whose key it refuses: `401`, an empty
 * body, and no header that lets a page of another origin read the answer, so
 * the browser refuses it. Playwright adds `access-control-allow-origin: <page
 * origin>` to a fulfilled answer that does not name that header, which would
 * let the page read the 401. Naming it with an empty value (no origin allowed)
 * is the only way to keep it out: the browser then refuses the answer as it
 * refuses the real one.
 */
const REFUSED_TILE_ANSWER = {
  status: 401,
  body: '',
  headers: { 'access-control-allow-origin': '' },
};

/** No tile request has ended for this long: the map has nothing left to load. */
const TILE_QUIET_MS = 1_000;

/** Resolves when the page has drawn 2 more frames (the map works per frame). */
const drawTwoFrames = (page: Page): Promise<void> =>
  page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            resolve();
          });
        });
      }),
  );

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

/** The status of every answer to the style request (filled while it runs). */
const recordStyleStatuses = (page: Page): number[] => {
  const statuses: number[] = [];
  page.on('response', (response) => {
    if (response.url() === VIETMAP_STYLE_URL) {
      statuses.push(response.status());
    }
  });
  return statuses;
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
        'https://maps.vietmap.vn/api/maps/raster/styles.json?apikey=e2e-tilemap-key',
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

  test('REQ-41-3: with a wrong key (the raster style answers 401 with an empty body) the load alert shows and the map is not busy', async ({
    page,
  }) => {
    const vietmapUrls = recordVietmapUrls(page);
    const styleStatuses = recordStyleStatuses(page);
    // A page route wins over the context route of the fixtures.
    await page.route(isStyleUrl, (route) =>
      route.fulfill({ status: 401, body: '' }),
    );

    await page.goto('/map');

    // The page asked for the raster style and got the 401: without this the
    // alert could come from any other failed request.
    await expect.poll(() => unique(styleStatuses)).toEqual([401]);
    await expect(loadAlert(page)).toBeVisible();
    await expect(shownAlerts(page)).toHaveText([LOAD_ERROR]);
    await expect(mapRegion(page)).toHaveAttribute('aria-busy', 'false');
    // A refused style is not asked for again, and nothing else is requested.
    await drawTwoFrames(page);
    expect(vietmapUrls).toEqual([VIETMAP_STYLE_URL]);
  });

  test('REQ-41-3: when the tiles of the raster style answer 401 with an empty body while the map loads, the load alert shows, and stays after the map finished loading', async ({
    page,
  }) => {
    const vietmapUrls = recordVietmapUrls(page);
    const styleStatuses = recordStyleStatuses(page);
    // Page routes win over the context route of the fixtures.
    await page.route(isStyleUrl, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(STYLE_WITH_TILES),
      }),
    );

    const tiles = {
      requested: 0,
      answered401: 0,
      refused: 0,
      lastRefusedAt: 0,
    };
    // The first tile request is held back: as long as one tile has no answer
    // the map cannot finish its first load, so the two scenarios are seen one
    // after the other (the alert while loading, then the alert after the load).
    let answerHeldTile: () => void = () => undefined;
    const heldTileMayAnswer = new Promise<void>((resolve) => {
      answerHeldTile = resolve;
    });
    await page.route(isTileUrl, async (route) => {
      tiles.requested += 1;
      if (tiles.requested === 1) {
        await heldTileMayAnswer;
      }
      await route.fulfill(REFUSED_TILE_ANSWER);
      tiles.answered401 += 1;
    });
    // The browser reports a refused answer as a failed request.
    page.on('requestfailed', (request) => {
      if (isTileUrl(new URL(request.url()))) {
        tiles.refused += 1;
        tiles.lastRefusedAt = Date.now();
      }
    });

    await page.goto('/map');

    // The page asked for the raster style and got it with 200: the alert
    // below comes from the tiles, not from the style.
    await expect.poll(() => unique(styleStatuses)).toEqual([200]);
    // Tiles answered 401 while the map is loading.
    await expect(loadAlert(page)).toBeVisible();
    await expect(shownAlerts(page)).toHaveText([LOAD_ERROR]);
    await expect(mapRegion(page)).toHaveAttribute('aria-busy', 'false');
    // Every tile but the held one has its 401.
    await expect.poll(() => tiles.requested - tiles.answered401).toBe(1);
    expect(tiles.answered401).toBeGreaterThanOrEqual(1);
    expect(unique(styleStatuses)).toEqual([200]);

    // Scenario "Alert stays after the first load": the last tile gets its 401,
    // so nothing is left to load and the map reports its first load.
    answerHeldTile();
    // The page has no element that says "the first load happened" (`aria-busy`
    // is `false` from the first error on), so the test waits for it: every
    // tile request has ended, none has ended for TILE_QUIET_MS, and the page
    // has drawn 2 more frames. The map reports the load in the frame after its
    // last tile failed; the code that cleared the alert on that load removed
    // it about 40 ms after the last tile, far inside the quiet period.
    await expect
      .poll(
        () => ({
          tilesWithoutAnswer: tiles.requested - tiles.answered401,
          tilesNotEnded: tiles.requested - tiles.refused,
          isQuiet: Date.now() - tiles.lastRefusedAt >= TILE_QUIET_MS,
        }),
        { timeout: 10_000 },
      )
      .toEqual({ tilesWithoutAnswer: 0, tilesNotEnded: 0, isQuiet: true });
    await drawTwoFrames(page);

    // The map asked VietMap only for the style and for tiles of its source,
    // among them the tile under the centre of the Vietnam overview.
    expect(tiles.answered401).toBe(tiles.requested);
    expect(unique(vietmapUrls)).toContain(OVERVIEW_CENTRE_TILE_URL);
    expect(
      unique(vietmapUrls).filter(
        (url) => url !== VIETMAP_STYLE_URL && !isTileUrl(new URL(url)),
      ),
    ).toEqual([]);

    await expect(
      loadAlert(page),
      'the load alert is still shown after the first load of the map',
    ).toBeVisible();
    await expect(shownAlerts(page)).toHaveText([LOAD_ERROR]);
    await expect(mapRegion(page)).toHaveAttribute('aria-busy', 'false');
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
