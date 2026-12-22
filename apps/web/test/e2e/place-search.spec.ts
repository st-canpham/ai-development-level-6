import type { Locator, Page, Route } from '@playwright/test';
import { expect, test, VIETMAP_STYLE_URL } from './support/fixtures';

// OpenSpec change add-place-search (PBI-11): searching a place on `/map`.
// Locale vi-VN. The api of browser e2e runs the fake map provider with its
// seed places ("Cầu Rồng" is `fake-cau-rong`), and the fixtures abort every
// request outside localhost, so the VietMap services are never called. Nobody
// signs in: the search runs as a guest.

const SEARCH_LABEL = 'Tìm địa điểm';
const SELECTED_PLACE = 'Địa điểm đã chọn';
const MAP_REGION = 'Bản đồ';
const LOAD_ERROR = 'Không tải được địa điểm. Vui lòng thử lại.';
const RETRY = 'Thử lại';
const CAU_RONG = 'Cầu Rồng';
const CAU_RONG_ADDRESS = 'Phường Hải Châu, Thành phố Đà Nẵng';
const VIETMAP_HOST = 'maps.vietmap.vn';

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
