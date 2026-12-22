import type { Locator, Page, Request, Route } from '@playwright/test';
import { expect, test, VIETMAP_STYLE_URL } from './support/fixtures';

// OpenSpec change add-place-search (PBI-11): searching a place on `/map`.
// Locale vi-VN. The api of browser e2e runs the fake map provider with its
// seed places ("Cầu Rồng" is `fake-cau-rong`), and the fixtures abort every
// request outside localhost, so the VietMap services are never called. Nobody
// signs in: the search runs as a guest.
//
// Review corrections: REQ-41-7 (the person's position is in no request to the
// api, so a search never sends it as `lat`/`lng`) and REQ-41-5 of the change
// keep-picked-place-in-view (a picked place stays in view when the position
// arrives after it).

const SEARCH_LABEL = 'Tìm địa điểm';
const SELECTED_PLACE = 'Địa điểm đã chọn';
const MAP_REGION = 'Bản đồ';
const LOAD_ERROR = 'Không tải được địa điểm. Vui lòng thử lại.';
const RETRY = 'Thử lại';
const CAU_RONG = 'Cầu Rồng';
const CAU_RONG_ADDRESS = 'Phường Hải Châu, Thành phố Đà Nẵng';
const VIETMAP_HOST = 'maps.vietmap.vn';
const USER_LOCATION = 'Vị trí của bạn';

/** Ha Noi, the position of the spec scenarios (REQ-41-5, REQ-41-7). */
const HA_NOI = { latitude: 21.0285, longitude: 105.8542 };
const POSITION_TEXTS = ['21.0285', '105.8542'];
/** Centre of the Vietnam overview, where the map opens (REQ-41-1). */
const OVERVIEW_CENTRE = { lat: 16, lng: 106 };
/** Location of the fake place "Cầu Rồng" (`fake-cau-rong`). */
const CAU_RONG_LOCATION = { lat: 16.0611, lng: 108.2272 };
/** How far the centre of a marker may be from the centre of the map. */
const MAX_CENTRE_OFFSET_PX = 4;
/** How far the mouse drags the map to the right. */
const DRAG_PX = 200;
/**
 * The mouse rests this long before it lets go of the map, so the map does not
 * glide on after the drag (it glides only on moves of the last 160 ms).
 */
const DRAG_REST_MS = 400;

/**
 * Start of the latitude and of the longitude of every point within about
 * 1000 m of Ha Noi: a centre that a zoom nudged by metres still holds them.
 */
const NEAR_POSITION_TEXTS = ['21.02', '105.85'];
/** The click that puts the keyboard on the map lands this far off its centre. */
const FOCUS_CLICK_OFFSET_PX = { x: 150, y: 100 };
/** The map ends a keyboard zoom (300 ms) well inside this time. */
const KEY_ZOOM_REST_MS = 1500;

const AUTOCOMPLETE_PATH = '/places/autocomplete';
const UNAVAILABLE = {
  statusCode: 502,
  code: 'MAP_PROVIDER_UNAVAILABLE',
  message: 'Map provider unavailable',
};

const searchBox = (page: Page): Locator =>
  page.getByRole('combobox', { name: SEARCH_LABEL, exact: true });

const cauRongOption = (page: Page): Locator =>
  page.getByRole('option', { name: CAU_RONG, exact: true });

const selectedPlace = (page: Page): Locator =>
  page.getByRole('region', { name: SELECTED_PLACE, exact: true });

const mapRegion = (page: Page): Locator =>
  page.getByRole('region', { name: MAP_REGION, exact: true });

// Next.js has its own, empty `alert` element (route announcer), so our alert
// is found by role plus text.
const loadAlert = (page: Page): Locator =>
  page.getByRole('alert').filter({ hasText: LOAD_ERROR });

const isAutocompleteCall = (url: URL): boolean =>
  url.pathname === AUTOCOMPLETE_PATH;

/** Method and status of every answer to a place search (filled while it runs). */
const recordAutocompleteAnswers = (page: Page): string[] => {
  const answers: string[] = [];
  page.on('response', (response) => {
    if (
      isAutocompleteCall(new URL(response.url())) &&
      response.request().method() === 'GET'
    ) {
      answers.push(`GET ${response.status()}`);
    }
  });
  return answers;
};

/** The URLs the page requests from VietMap (filled while it runs). */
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

const positionMarker = (page: Page): Locator =>
  page.getByRole('img', { name: USER_LOCATION, exact: true });

const cauRongMarker = (page: Page): Locator =>
  mapRegion(page).getByRole('img', { name: CAU_RONG, exact: true });

const holdsPosition = (text: string): boolean =>
  POSITION_TEXTS.some((position) => text.includes(position));

const isNearPosition = (text: string): boolean =>
  NEAR_POSITION_TEXTS.some((position) => text.includes(position));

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

/**
 * Distance on each axis between the tip of a place pin (the middle of its
 * bottom edge, the point that marks the place) and the centre of the map. The
 * pin stands on its place, so the middle of its picture is half a pin higher.
 */
const pinTipOffset = async (
  pin: Locator,
  map: Locator,
): Promise<{ x: number; y: number }> => {
  const [a, b] = await Promise.all([pin.boundingBox(), map.boundingBox()]);
  if (a === null || b === null) {
    return { x: Number.POSITIVE_INFINITY, y: Number.POSITIVE_INFINITY };
  }
  return {
    x: Math.abs(a.x + a.width / 2 - (b.x + b.width / 2)),
    y: Math.abs(a.y + a.height - (b.y + b.height / 2)),
  };
};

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

/** The search request the page sends to the api for the text `query`. */
const waitForSearchOf = (page: Page, query: string): Promise<Request> =>
  page.waitForRequest((request) => {
    const url = new URL(request.url());
    return (
      request.method() === 'GET' &&
      isAutocompleteCall(url) &&
      url.searchParams.get('q') === query
    );
  });

/** `lat` and `lng` of a search request, as numbers (`NaN` when missing). */
const nearOf = (request: Request): { lat: number; lng: number } => {
  const { searchParams } = new URL(request.url());
  return {
    lat: Number(searchParams.get('lat') ?? 'NaN'),
    lng: Number(searchParams.get('lng') ?? 'NaN'),
  };
};

/** What the init script of `holdPositionAnswer` keeps on `window`. */
interface HeldPositionWindow {
  e2eHeldPosition: { asked: number; succeed: PositionCallback | null };
}

/**
 * Replaces the browser's position request before the page loads: the request
 * is counted and gets no answer until `releasePosition`. Playwright's own
 * geolocation answers at once, which is too early for a pick made first.
 */
const holdPositionAnswer = async (page: Page): Promise<void> => {
  await page.addInitScript(() => {
    const held: HeldPositionWindow['e2eHeldPosition'] = {
      asked: 0,
      succeed: null,
    };
    (window as unknown as HeldPositionWindow).e2eHeldPosition = held;
    Object.defineProperty(navigator.geolocation, 'getCurrentPosition', {
      configurable: true,
      value: (succeed: PositionCallback) => {
        held.asked += 1;
        held.succeed = succeed;
      },
    });
  });
};

/** How many times the page has asked for the position so far. */
const positionRequests = (page: Page): Promise<number> =>
  page.evaluate(
    () => (window as unknown as HeldPositionWindow).e2eHeldPosition.asked,
  );

/** Answers the held position request with `position`. */
const releasePosition = (
  page: Page,
  position: { latitude: number; longitude: number },
): Promise<void> =>
  page.evaluate(({ latitude, longitude }) => {
    const { succeed } = (window as unknown as HeldPositionWindow)
      .e2eHeldPosition;
    if (succeed === null) {
      throw new Error('the page has not asked for the position');
    }
    succeed({
      coords: { latitude, longitude, accuracy: 20 },
      timestamp: Date.now(),
    } as unknown as GeolocationPosition);
  }, position);

/** Lets `ms` pass in the page. */
const rest = (page: Page, ms: number): Promise<void> =>
  page.evaluate(
    (time) =>
      new Promise<void>((resolve) => {
        setTimeout(resolve, time);
      }),
    ms,
  );

test.describe('REQ-11-1 REQ-11-3 REQ-11-4 searching a place on the map', () => {
  test('REQ-11-1 REQ-11-3: a person who is not signed in types "cầu", picks "Cầu Rồng", and sees it in the panel and on the map', async ({
    page,
  }) => {
    const vietmapUrls = recordVietmapUrls(page);
    const autocompleteAnswers = recordAutocompleteAnswers(page);

    await page.goto('/map');
    await expect(searchBox(page)).toBeVisible();
    await expect(selectedPlace(page)).toHaveCount(0);

    await searchBox(page).fill('cầu');

    // REQ-11-1: the suggestions of the api, each an option named by the place.
    await expect(cauRongOption(page)).toBeVisible();
    await expect(
      page.getByRole('option', { name: 'Cầu Sông Hàn', exact: true }),
    ).toBeVisible();
    expect(unique(autocompleteAnswers)).toEqual(['GET 200']);

    await cauRongOption(page).click();

    // REQ-11-3: the picked place, with its name and address.
    await expect(selectedPlace(page)).toBeVisible();
    await expect(
      selectedPlace(page).getByText(CAU_RONG, { exact: true }),
    ).toBeVisible();
    await expect(
      selectedPlace(page).getByText(CAU_RONG_ADDRESS, { exact: true }),
    ).toBeVisible();
    // Its marker on the map.
    await expect(
      mapRegion(page).getByRole('img', { name: CAU_RONG, exact: true }),
    ).toBeVisible();
    await expect(loadAlert(page)).toHaveCount(0);
    // The browser asked VietMap for the map style only: the search and the
    // place came from our api.
    expect(unique(vietmapUrls)).toEqual([VIETMAP_STYLE_URL]);
  });

  test('REQ-11-4: when the search answers 502 MAP_PROVIDER_UNAVAILABLE the load alert shows, and "Thử lại" brings the option "Cầu Rồng"', async ({
    page,
  }) => {
    const autocompleteAnswers = recordAutocompleteAnswers(page);
    // Only the search itself is answered here; its CORS preflight goes on to
    // the api. The page calls the api with credentials, so the answer names
    // the page origin and allows credentials, as the api does.
    const failSearch = async (route: Route): Promise<void> => {
      if (route.request().method() !== 'GET') {
        await route.fallback();
        return;
      }
      await route.fulfill({
        status: 502,
        contentType: 'application/json',
        headers: {
          'access-control-allow-origin': new URL(page.url()).origin,
          'access-control-allow-credentials': 'true',
        },
        body: JSON.stringify(UNAVAILABLE),
      });
    };
    await page.route(isAutocompleteCall, failSearch);

    await page.goto('/map');
    await expect(searchBox(page)).toBeVisible();
    await searchBox(page).fill('cầu');

    await expect(loadAlert(page)).toBeVisible();
    expect(unique(autocompleteAnswers)).toEqual(['GET 502']);
    await expect(cauRongOption(page)).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: RETRY, exact: true }),
    ).toBeVisible();

    // The map provider is back: the same search is sent again.
    await page.unroute(isAutocompleteCall, failSearch);
    await page.getByRole('button', { name: RETRY, exact: true }).click();

    await expect(cauRongOption(page)).toBeVisible();
    await expect(loadAlert(page)).toHaveCount(0);
    expect(autocompleteAnswers.at(-1)).toBe('GET 200');
  });
});

test.describe('REQ-41-7 a place search never sends the position of the person', () => {
  test.describe('position allowed in Ha Noi', () => {
    test.use({ geolocation: HA_NOI, permissions: ['geolocation'] });

    test('REQ-41-7: with the map moved to 21.0285, 105.8542, typing "cầu" searches near 16, 106 and 0 api requests hold the position', async ({
      page,
    }) => {
      const requests: Request[] = [];
      page.on('request', (request) => requests.push(request));

      await page.goto('/map');
      // The map has moved to the position: its marker is in the centre.
      await expect(positionMarker(page)).toBeVisible();
      await expect(mapRegion(page)).toHaveAttribute('aria-busy', 'false');
      await expect(async () => {
        const offset = await centreOffset(
          positionMarker(page),
          mapRegion(page),
        );
        expect(offset.x).toBeLessThanOrEqual(MAX_CENTRE_OFFSET_PX);
        expect(offset.y).toBeLessThanOrEqual(MAX_CENTRE_OFFSET_PX);
      }).toPass({ timeout: 5_000 });

      const [search] = await Promise.all([
        waitForSearchOf(page, 'cầu'),
        searchBox(page).fill('cầu'),
      ]);
      await expect(cauRongOption(page)).toBeVisible();

      // The person moved the map by no hand: the search is near the overview
      // centre, not near the centre of the map, which is the position.
      expect(nearOf(search)).toEqual(OVERVIEW_CENTRE);
      const apiOrigin = new URL(search.url()).origin;
      const apiRequests = requests.filter(
        (request) => new URL(request.url()).origin === apiOrigin,
      );
      expect(apiRequests.map((request) => request.url())).toContain(
        search.url(),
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
    });

    test('REQ-41-7: with the map moved to 21.0285, 105.8542 and then zoomed in with the + key, typing "cầu" searches near 16, 106 and 0 api requests hold 21.02 or 105.85', async ({
      page,
    }) => {
      const requests: Request[] = [];
      page.on('request', (request) => requests.push(request));

      await page.goto('/map');
      // The map has moved to the position: its marker is in the centre.
      await expect(positionMarker(page)).toBeVisible();
      await expect(mapRegion(page)).toHaveAttribute('aria-busy', 'false');
      await expect(async () => {
        const offset = await centreOffset(
          positionMarker(page),
          mapRegion(page),
        );
        expect(offset.x).toBeLessThanOrEqual(MAX_CENTRE_OFFSET_PX);
        expect(offset.y).toBeLessThanOrEqual(MAX_CENTRE_OFFSET_PX);
      }).toPass({ timeout: 5_000 });
      const box = await mapRegion(page).boundingBox();
      expect(box).not.toBeNull();

      // The person clicks the map beside the marker, which puts the keyboard
      // on it, and zooms in with the + key: a move by hand (it carries the key
      // event) that leaves the centre on the position.
      await page.mouse.click(
        (box?.x ?? 0) + (box?.width ?? 0) / 2 + FOCUS_CLICK_OFFSET_PX.x,
        (box?.y ?? 0) + (box?.height ?? 0) / 2 + FOCUS_CLICK_OFFSET_PX.y,
      );
      await page.keyboard.press('+');
      await rest(page, KEY_ZOOM_REST_MS);
      await drawTwoFrames(page);
      // Zoomed, not moved away: the position is still in the centre.
      const offsetAfterZoom = await centreOffset(
        positionMarker(page),
        mapRegion(page),
      );
      expect(offsetAfterZoom.x).toBeLessThanOrEqual(MAX_CENTRE_OFFSET_PX);
      expect(offsetAfterZoom.y).toBeLessThanOrEqual(MAX_CENTRE_OFFSET_PX);

      const [search] = await Promise.all([
        waitForSearchOf(page, 'cầu'),
        searchBox(page).fill('cầu'),
      ]);
      await expect(cauRongOption(page)).toBeVisible();

      // A hand move less than 5000 m from the position is not a search
      // centre: the search stays near the overview centre.
      expect(nearOf(search)).toEqual(OVERVIEW_CENTRE);
      const apiOrigin = new URL(search.url()).origin;
      const apiRequests = requests.filter(
        (request) => new URL(request.url()).origin === apiOrigin,
      );
      expect(apiRequests.map((request) => request.url())).toContain(
        search.url(),
      );
      expect(
        apiRequests
          .filter(
            (request) =>
              isNearPosition(request.url()) ||
              isNearPosition(request.postData() ?? ''),
          )
          .map((request) => `${request.method()} ${request.url()}`),
      ).toEqual([]);
    });
  });

  test('REQ-41-7: after picking "Cầu Rồng", typing "bảo tàng" searches near the picked place, 16.0611, 108.2272', async ({
    page,
  }) => {
    await page.goto('/map');
    await searchBox(page).fill('cầu');
    await cauRongOption(page).click();
    await expect(selectedPlace(page)).toBeVisible();
    await expect(cauRongMarker(page)).toBeVisible();

    // Typed at once: the search is near the place from the moment it is
    // picked, wherever the camera is on its way to it.
    const [search] = await Promise.all([
      waitForSearchOf(page, 'bảo tàng'),
      searchBox(page).fill('bảo tàng'),
    ]);

    expect(nearOf(search)).toEqual(CAU_RONG_LOCATION);
  });

  test('REQ-41-7: without a position, after the person drags the map, typing "cầu" searches near the new map centre, not 16, 106', async ({
    page,
  }) => {
    await page.goto('/map');
    await expect(mapRegion(page)).toHaveAttribute('aria-busy', 'false');
    await expect(positionMarker(page)).toHaveCount(0);
    const box = await mapRegion(page).boundingBox();
    expect(box).not.toBeNull();
    const start = {
      x: (box?.x ?? 0) + (box?.width ?? 0) / 2,
      y: (box?.y ?? 0) + (box?.height ?? 0) / 2,
    };

    // The person pulls the map 200 px to the right, rests, and lets go.
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(start.x + DRAG_PX, start.y, { steps: 10 });
    await rest(page, DRAG_REST_MS);
    await page.mouse.up();
    await drawTwoFrames(page);

    const [search] = await Promise.all([
      waitForSearchOf(page, 'cầu'),
      searchBox(page).fill('cầu'),
    ]);

    const near = nearOf(search);
    expect(Number.isFinite(near.lat)).toBe(true);
    expect(Number.isFinite(near.lng)).toBe(true);
    expect(near).not.toEqual(OVERVIEW_CENTRE);
    // Pulled to the right: the centre is now west of the overview centre.
    expect(near.lng).toBeLessThan(OVERVIEW_CENTRE.lng);
  });
});

test.describe('REQ-41-5 a picked place stays in view', () => {
  test('REQ-41-5: when the position 21.0285, 105.8542 arrives after "Cầu Rồng" was picked, its marker stays in the centre of the map and the marker "Vị trí của bạn" shows', async ({
    page,
  }) => {
    await holdPositionAnswer(page);

    await page.goto('/map');
    await expect(mapRegion(page)).toHaveAttribute('aria-busy', 'false');
    // The page asked for the position and has no answer yet.
    await expect.poll(() => positionRequests(page)).toBe(1);
    await expect(positionMarker(page)).toHaveCount(0);

    await searchBox(page).fill('cầu');
    await cauRongOption(page).click();
    await expect(selectedPlace(page)).toBeVisible();
    await expect(cauRongMarker(page)).toBeVisible();
    // The camera has reached the place: no move is in flight any more.
    await expect(async () => {
      const offset = await pinTipOffset(cauRongMarker(page), mapRegion(page));
      expect(offset.x).toBeLessThanOrEqual(MAX_CENTRE_OFFSET_PX);
      expect(offset.y).toBeLessThanOrEqual(MAX_CENTRE_OFFSET_PX);
    }, 'before the position: the marker "Cầu Rồng" points at the centre of the map').toPass(
      { timeout: 15_000 },
    );

    await releasePosition(page, HA_NOI);

    await expect(positionMarker(page)).toBeVisible();
    await expect(positionMarker(page)).toHaveCount(1);
    // The position marker is drawn, so a camera move it made has happened by
    // the second frame after it.
    await drawTwoFrames(page);
    const offset = await pinTipOffset(cauRongMarker(page), mapRegion(page));
    expect(
      offset.x,
      'after the position: horizontal distance of the tip of the marker "Cầu Rồng" from the centre of the map',
    ).toBeLessThanOrEqual(MAX_CENTRE_OFFSET_PX);
    expect(
      offset.y,
      'after the position: vertical distance of the tip of the marker "Cầu Rồng" from the centre of the map',
    ).toBeLessThanOrEqual(MAX_CENTRE_OFFSET_PX);
    expect(await positionRequests(page)).toBe(1);
  });
});
