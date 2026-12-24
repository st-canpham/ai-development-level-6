import type { Locator, Page, Response, Route } from '@playwright/test';
import {
  expect,
  newGoogleIdentity,
  signInWithGoogle,
  test,
} from './support/fixtures';

// OpenSpec changes add-trips and trips-city-destination (PBI-46): creating a
// trip on the home page, the list on `/trips` and the trip page. Locale vi-VN.
// The api of browser e2e runs the fake map provider, whose city search knows
// "Thành phố Đà Lạt" (`fake-thanh-pho-da-lat`), and the fixtures abort every
// request outside localhost. Each test starts in a new browser context, so as
// a new person without an account and without trips.
//
// The destination box offers cities only (REQ-46-10), and dates are picked in
// a calendar (REQ-46-11): a button named by its label opens a dialog with a
// year and a month dropdown and one button per day.
//
// Only the place reference of a destination is stored (REQ-46-1): a trip made
// on the home page has no name, and the web shows the name of the destination,
// which the api reads from the map provider for each answer (REQ-46-3), as its
// title.

const DESTINATION_LABEL = 'Bạn muốn đi đâu?';
const START_DATE_LABEL = 'Ngày đi (không bắt buộc)';
const END_DATE_LABEL = 'Ngày về (không bắt buộc)';
const DAY_COUNT_LABEL = 'Số ngày';
const SUBMIT = 'Bắt đầu lên kế hoạch';
const DESTINATION_REQUIRED = 'Chọn một điểm đến trong danh sách.';
const DAY_COUNT_RANGE = 'Số ngày từ 1 đến 30.';
const CREATE_ERROR = 'Không tạo được chuyến đi.';
const LOAD_ERROR = 'Không tải được chuyến đi.';
const START_DATE_INVALID = 'Ngày đi không hợp lệ.';
const RETRY = 'Thử lại';
const HEADER_TRIPS_LINK = 'Chuyến đi';
const LIST_TITLE = 'Chuyến đi của tôi';
const LIST_EMPTY = 'Bạn chưa có chuyến đi nào.';
const EDIT = 'Sửa';
const SAVE = 'Lưu';
const NAME_LABEL = 'Tên chuyến đi';
const NAME_INVALID = 'Nhập tên chuyến đi (tối đa 100 ký tự).';
const UNTITLED = 'Chuyến đi chưa đặt tên';
const DESTINATION_UNAVAILABLE = 'Chưa tải được thông tin điểm đến.';
const DELETE = 'Xoá chuyến đi';
const DELETE_DIALOG = 'Xoá chuyến đi này?';
const DELETE_CONFIRM = 'Xoá';
const NOT_FOUND = 'Không tìm thấy chuyến đi.';
const BACK_TO_LIST = 'Về danh sách chuyến đi';
const ACCOUNT_BUTTON = 'Tài khoản';
const DA_LAT = 'Thành phố Đà Lạt';
const DA_LAT_ADDRESS = 'Thành phố Đà Lạt, Tỉnh Lâm Đồng';
const DA_LAT_DESTINATION = 'Thành phố Đà Lạt · Thành phố Đà Lạt, Tỉnh Lâm Đồng';
const DA_LAT_PLACE_ID = 'fake-thanh-pho-da-lat';
const NO_PLACES = 'Không tìm thấy địa điểm';
const ATTRIBUTION = 'Dữ liệu địa điểm từ VietMap';
const SAVE_BANNER_TITLE = 'Đăng nhập để lưu';
const AUTOCOMPLETE_PATH = '/places/autocomplete';
const DATE_PLACEHOLDER = 'Chọn ngày';
const CLEAR_START_DATE = 'Xoá ngày đi';
const CLEAR_END_DATE = 'Xoá ngày về';
const YEAR_DROPDOWN = 'Chọn năm';
const MONTH_DROPDOWN = 'Chọn tháng';
const PREVIOUS_MONTH = 'Tháng trước';
const NEXT_MONTH = 'Tháng sau';
/** The years a calendar offers: 2000 to 2100 (REQ-46-11). */
const CALENDAR_YEARS = Array.from({ length: 101 }, (_unused, index) =>
  String(2000 + index),
);
const UNKNOWN_TRIP_ID = '3f2b8c1e-5d4a-4e6f-9a7b-1c2d3e4f5a6b';
const TRIP_URL =
  /\/trips\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const TRIPS_PATH = '/trips';
const REFRESH_PATH = '/auth/refresh';
const GUEST_PATH = '/auth/guest';
const UNAVAILABLE = {
  statusCode: 502,
  code: 'MAP_PROVIDER_UNAVAILABLE',
  message: 'Map provider unavailable',
};

const destinationBox = (page: Page): Locator =>
  page.getByRole('combobox', { name: DESTINATION_LABEL, exact: true });

const daLatOption = (page: Page): Locator =>
  page.getByRole('option', { name: DA_LAT, exact: true });

/** A day of a calendar. `month` is 1 to 12. */
interface CalendarDay {
  year: number;
  month: number;
  day: number;
}

const twoDigits = (value: number): string => String(value).padStart(2, '0');

/** The date field named `label`: it shows "Chọn ngày" or `dd/MM/yyyy`. */
const dateField = (page: Page, label: string): Locator =>
  page.getByRole('button', { name: label, exact: true });

/** The calendar of the date field named `label`, while it is open. */
const calendarOf = (page: Page, label: string): Locator =>
  page.getByRole('dialog', { name: label, exact: true });

/**
 * The button of a day in an open calendar. Day buttons are named with the
 * whole date ("Thứ Sáu, ngày 15 tháng 01 năm 2027"), so a day of the month
 * before or after, shown in the same grid, never matches.
 */
const dayButton = (calendar: Locator, { year, month, day }: CalendarDay) =>
  calendar.getByRole('button', {
    name: new RegExp(
      `ngày ${twoDigits(day)} tháng ${twoDigits(month)} năm ${year}`,
    ),
  });

/**
 * Opens the calendar of the date field `label` on the month of `shown`,
 * through its year and month dropdowns, and returns the calendar.
 */
const openCalendar = async (
  page: Page,
  label: string,
  shown: Pick<CalendarDay, 'year' | 'month'>,
): Promise<Locator> => {
  await expect(dateField(page, label)).toBeVisible();
  await dateField(page, label).click();
  const calendar = calendarOf(page, label);
  await expect(calendar).toBeVisible();
  await calendar
    .getByRole('combobox', { name: YEAR_DROPDOWN, exact: true })
    .selectOption(String(shown.year));
  await calendar
    .getByRole('combobox', { name: MONTH_DROPDOWN, exact: true })
    .selectOption(String(shown.month - 1));
  return calendar;
};

/** Picks `date` in the calendar of the date field `label`, which then closes. */
const pickDate = async (
  page: Page,
  label: string,
  date: CalendarDay,
): Promise<void> => {
  const calendar = await openCalendar(page, label, date);
  await dayButton(calendar, date).click();
  await expect(calendar).toHaveCount(0);
};

const JAN_15_2027: CalendarDay = { year: 2027, month: 1, day: 15 };
const JAN_17_2027: CalendarDay = { year: 2027, month: 1, day: 17 };

const dayCountBox = (page: Page): Locator =>
  page.getByLabel(DAY_COUNT_LABEL, { exact: true });

const submitButton = (page: Page): Locator =>
  page.getByRole('button', { name: SUBMIT, exact: true });

const dayHeadings = (page: Page): Locator =>
  page.getByRole('heading', { level: 2 });

// Next.js has its own, empty `alert` element (route announcer), so our alert
// is found by role plus text.
const createAlert = (page: Page): Locator =>
  page.getByRole('alert').filter({ hasText: CREATE_ERROR });

/** A call of the web to `<api>/trips` (the page `/trips` is a GET). */
const isCreateCall = (url: URL): boolean => url.pathname === TRIPS_PATH;

/** A response of the api call `method path` (CORS preflights excluded). */
const isApiCall =
  (method: string, path: RegExp | string) =>
  (response: Response): boolean => {
    const { pathname } = new URL(response.url());
    return (
      response.request().method() === method &&
      (typeof path === 'string' ? pathname === path : path.test(pathname))
    );
  };

const loadAlert = (page: Page): Locator =>
  page.getByRole('alert').filter({ hasText: LOAD_ERROR });

/** The `method` requests the page sends from now on to a path `matches`. */
const recordCalls = (
  page: Page,
  method: string,
  matches: (pathname: string) => boolean,
): string[] => {
  const sent: string[] = [];
  page.on('request', (request) => {
    const { pathname } = new URL(request.url());
    if (request.method() === method && matches(pathname)) {
      sent.push(`${method} ${pathname}`);
    }
  });
  return sent;
};

/**
 * Answers `POST /auth/refresh` with `503` in place of the api, which never
 * sees the call: the refresh cookie of the person stays valid. The CORS
 * preflight goes on. Returns the function that removes the handler.
 */
const failSessionRestore = async (page: Page): Promise<() => Promise<void>> => {
  const isRefreshCall = (url: URL): boolean => url.pathname === REFRESH_PATH;
  const origin = new URL(page.url()).origin;
  const answer503 = async (route: Route): Promise<void> => {
    if (route.request().method() !== 'POST') {
      await route.fallback();
      return;
    }
    await route.fulfill({
      status: 503,
      contentType: 'application/json',
      headers: {
        'access-control-allow-origin': origin,
        'access-control-allow-credentials': 'true',
      },
      body: JSON.stringify({
        statusCode: 503,
        message: 'Service Unavailable',
      }),
    });
  };
  await page.route(isRefreshCall, answer503);
  return () => page.unroute(isRefreshCall, answer503);
};

/** The `POST /trips` requests the page sends (filled while it runs). */
const recordCreateCalls = (page: Page): string[] => {
  const created: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST' && isCreateCall(new URL(request.url()))) {
      created.push(request.postData() ?? '');
    }
  });
  return created;
};

/**
 * Opens `/` and picks "Thành phố Đà Lạt" from the suggestions for "đà lạt":
 * the list closes and the box shows the city (REQ-46-10).
 */
const pickDaLat = async (page: Page): Promise<void> => {
  await page.goto('/');
  await destinationBox(page).fill('đà lạt');
  await expect(daLatOption(page)).toBeVisible();
  await daLatOption(page).click();
  await expect(destinationBox(page)).toHaveValue(DA_LAT);
  await expect(page.getByRole('option')).toHaveCount(0);
};

/** The `q` and `type` of each city or place search the page sends. */
const recordSearches = (
  page: Page,
): { q: string | null; type: string | null }[] => {
  const searches: { q: string | null; type: string | null }[] = [];
  page.on('request', (request) => {
    const { pathname, searchParams } = new URL(request.url());
    if (request.method() === 'GET' && pathname === AUTOCOMPLETE_PATH) {
      searches.push({
        q: searchParams.get('q'),
        type: searchParams.get('type'),
      });
    }
  });
  return searches;
};

const pageHeading = (page: Page, name: string): Locator =>
  page.getByRole('heading', { level: 1, name, exact: true });

/**
 * Creates an unnamed trip of 3 days to "Thành phố Đà Lạt" on the home page and
 * ends on its page, once its days show. The heading is left to each test.
 */
const createUnnamedTrip = async (page: Page): Promise<void> => {
  await pickDaLat(page);
  await dayCountBox(page).fill('3');
  await submitButton(page).click();
  await expect(page).toHaveURL(TRIP_URL);
  await expect(dayHeadings(page)).toHaveText(['Ngày 1', 'Ngày 2', 'Ngày 3']);
};

/**
 * The same, and the page is headed "Thành phố Đà Lạt": the trip has no name,
 * so the title is the destination's name the api read from the map provider.
 */
const createDaLatTrip = async (page: Page): Promise<void> => {
  await createUnnamedTrip(page);
  await expect(pageHeading(page, DA_LAT)).toBeVisible();
};

/** The JSON bodies of the `PATCH /trips/<id>` requests the page sends. */
const recordPatchBodies = (page: Page): unknown[] => {
  const bodies: unknown[] = [];
  page.on('request', (request) => {
    const { pathname } = new URL(request.url());
    if (request.method() === 'PATCH' && TRIP_URL.test(pathname)) {
      bodies.push(JSON.parse(request.postData() ?? 'null') as unknown);
    }
  });
  return bodies;
};

/** Goes to `/trips` through the header link, keeping the session of the page. */
const openTripList = async (page: Page): Promise<void> => {
  await page
    .getByRole('link', { name: HEADER_TRIPS_LINK, exact: true })
    .click();
  await expect(
    page.getByRole('heading', { level: 1, name: LIST_TITLE, exact: true }),
  ).toBeVisible();
};

test.describe('REQ-46-1 REQ-46-3 REQ-46-10 creating a trip on the home page', () => {
  test('REQ-46-10 REQ-46-1 REQ-46-3: a person without an account picks "Thành phố Đà Lạt" (the list closes and the box shows it), types 3 days, lands on the page of an unnamed trip headed "Thành phố Đà Lạt" with "Ngày 1" to "Ngày 3", and /trips lists the trip under "Thành phố Đà Lạt"', async ({
    page,
  }) => {
    const createCalls = recordCreateCalls(page);

    await page.goto('/');
    await expect(
      page.getByRole('heading', {
        level: 1,
        name: 'Lên kế hoạch chuyến đi',
        exact: true,
      }),
    ).toBeVisible();
    await destinationBox(page).fill('đà lạt');
    // The suggestions of the city search, each an option named by the city.
    await expect(daLatOption(page)).toBeVisible();
    await daLatOption(page).click();
    // REQ-46-10: the list closes and the box shows the picked city.
    await expect(destinationBox(page)).toHaveValue(DA_LAT);
    await expect(page.getByRole('option')).toHaveCount(0);
    await dayCountBox(page).fill('3');
    await submitButton(page).click();

    // REQ-46-1: the web goes to the page of the new trip. No name was sent,
    // so the trip has none.
    await expect(page).toHaveURL(TRIP_URL);
    await expect(dayHeadings(page)).toHaveText(['Ngày 1', 'Ngày 2', 'Ngày 3']);
    expect(createCalls.map((body) => JSON.parse(body) as unknown)).toEqual([
      { destinationPlaceId: DA_LAT_PLACE_ID, dayCount: 3 },
    ]);
    // REQ-46-3: the destination is read from the map provider, and its name
    // is the title of the unnamed trip.
    await expect(pageHeading(page, DA_LAT)).toBeVisible();
    await expect(
      page.getByText(DA_LAT_DESTINATION, { exact: true }),
    ).toBeVisible();
    await expect(pageHeading(page, UNTITLED)).toHaveCount(0);
    await expect(
      page.getByText(DESTINATION_UNAVAILABLE, { exact: true }),
    ).toHaveCount(0);

    // The same after a reload: nothing of the destination is kept in the page.
    await page.reload();
    await expect(pageHeading(page, DA_LAT)).toBeVisible();
    await expect(
      page.getByText(DA_LAT_DESTINATION, { exact: true }),
    ).toBeVisible();

    // REQ-46-3: the list holds the trip, titled with its destination, and its
    // days. An unnamed trip carries the destination's name once, as its title.
    await openTripList(page);
    const tripLink = page.getByRole('link', { name: DA_LAT, exact: true });
    await expect(tripLink).toBeVisible();
    await expect(tripLink).toHaveAttribute('href', TRIP_URL);
    const tripItem = page.getByRole('listitem').filter({ has: tripLink });
    await expect(tripItem).toContainText('3 ngày');
    await expect(tripItem.getByText(DA_LAT, { exact: true })).toHaveCount(1);
    await expect(page.getByText(LIST_EMPTY, { exact: true })).toHaveCount(0);
    await expect(
      page.getByRole('link', { name: UNTITLED, exact: true }),
    ).toHaveCount(0);
  });

  test('REQ-46-11 REQ-46-1: picking 15 January 2027 in the calendar of "Ngày đi (không bắt buộc)" and 17 January 2027 in that of "Ngày về (không bắt buộc)" shows "15/01/2027" and "17/01/2027", "3 ngày" in place of "Số ngày", and the trip page shows "Ngày 1 · 15/01/2027" to "Ngày 3 · 17/01/2027"', async ({
    page,
  }) => {
    const createCalls = recordCreateCalls(page);
    await pickDaLat(page);
    await expect(dayCountBox(page)).toBeVisible();
    await expect(dateField(page, START_DATE_LABEL)).toHaveText(
      DATE_PLACEHOLDER,
    );
    await expect(dateField(page, END_DATE_LABEL)).toHaveText(DATE_PLACEHOLDER);

    // The calendar offers the years 2000 to 2100, no other.
    const startCalendar = await openCalendar(
      page,
      START_DATE_LABEL,
      JAN_15_2027,
    );
    await expect(
      startCalendar
        .getByRole('combobox', { name: YEAR_DROPDOWN, exact: true })
        .getByRole('option'),
    ).toHaveText(CALENDAR_YEARS);
    await expect(startCalendar.getByRole('grid')).toBeVisible();
    await dayButton(startCalendar, JAN_15_2027).click();
    // Picking a day closes the calendar and shows the day on the field.
    await expect(startCalendar).toHaveCount(0);
    await expect(dateField(page, START_DATE_LABEL)).toHaveText('15/01/2027');

    await pickDate(page, END_DATE_LABEL, JAN_17_2027);
    await expect(dateField(page, END_DATE_LABEL)).toHaveText('17/01/2027');

    await expect(page.getByText('3 ngày', { exact: true })).toBeVisible();
    await expect(dayCountBox(page)).toHaveCount(0);

    await submitButton(page).click();

    await expect(page).toHaveURL(TRIP_URL);
    await expect(dayHeadings(page)).toHaveText([
      'Ngày 1 · 15/01/2027',
      'Ngày 2 · 16/01/2027',
      'Ngày 3 · 17/01/2027',
    ]);
    expect(createCalls.map((body) => JSON.parse(body) as unknown)).toEqual([
      {
        destinationPlaceId: DA_LAT_PLACE_ID,
        dayCount: 3,
        startDate: '2027-01-15',
      },
    ]);
  });

  test('REQ-46-2: 31 in "Số ngày" shows "Số ngày từ 1 đến 30." and nothing is created', async ({
    page,
  }) => {
    const createCalls = recordCreateCalls(page);
    await pickDaLat(page);

    await dayCountBox(page).fill('31');
    await submitButton(page).click();

    await expect(
      page.getByText(DAY_COUNT_RANGE, { exact: true }),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/$/);
    expect(createCalls).toEqual([]);
    await openTripList(page);
    await expect(page.getByText(LIST_EMPTY, { exact: true })).toBeVisible();
  });

  test('REQ-46-2: pressing "Bắt đầu lên kế hoạch" without picking a suggestion shows "Chọn một điểm đến trong danh sách." and nothing is created', async ({
    page,
  }) => {
    const createCalls = recordCreateCalls(page);
    await page.goto('/');

    // The city is listed, and the person does not pick it.
    await destinationBox(page).fill('đà lạt');
    await expect(daLatOption(page)).toBeVisible();
    await dayCountBox(page).fill('3');
    await submitButton(page).click();

    await expect(
      page.getByText(DESTINATION_REQUIRED, { exact: true }),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/$/);
    expect(createCalls).toEqual([]);
    await openTripList(page);
    await expect(page.getByText(LIST_EMPTY, { exact: true })).toBeVisible();
  });

  test('REQ-46-1: when POST /trips answers 502 the alert "Không tạo được chuyến đi." shows and the person stays on the home page', async ({
    page,
  }) => {
    // Only the create call itself is answered here; its CORS preflight and
    // the page `/trips` go on. The page calls the api with credentials, so
    // the answer names the page origin and allows credentials, as the api does.
    const failCreate = async (route: Route): Promise<void> => {
      if (route.request().method() !== 'POST') {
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
    await page.route(isCreateCall, failCreate);
    await pickDaLat(page);

    await dayCountBox(page).fill('3');
    await submitButton(page).click();

    await expect(createAlert(page)).toBeVisible();
    await expect(
      createAlert(page).getByRole('button', { name: RETRY, exact: true }),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/$/);
  });
});

test.describe('REQ-46-3 a trip whose destination the map provider cannot return', () => {
  test('REQ-46-3: when GET /trips/<id> answers the trip with destination null and name null, the page is headed "Chuyến đi chưa đặt tên" and shows "Chưa tải được thông tin điểm đến." with its 3 days, and the list names it "Chuyến đi chưa đặt tên"', async ({
    page,
  }) => {
    await pickDaLat(page);
    await dayCountBox(page).fill('3');
    const [created] = await Promise.all([
      page.waitForResponse(isApiCall('POST', TRIPS_PATH)),
      submitButton(page).click(),
    ]);
    expect(created.status()).toBe(201);
    const apiOrigin = new URL(created.url()).origin;
    const { id: tripId } = (await created.json()) as { id: string };
    await expect(page).toHaveURL(TRIP_URL);

    // The api answers as while the map provider fails: the same trip, with
    // `destination` null. The real answer is fetched and only those two
    // fields are replaced, so ids, dates and CORS headers are the api's.
    const withoutDestination = (trip: object): object => ({
      ...trip,
      name: null,
      destination: null,
    });
    const isTripRead = (url: URL): boolean =>
      url.origin === apiOrigin && url.pathname === `${TRIPS_PATH}/${tripId}`;
    const isListRead = (url: URL): boolean =>
      url.origin === apiOrigin && url.pathname === TRIPS_PATH;
    await page.route(isTripRead, async (route) => {
      if (route.request().method() !== 'GET') {
        await route.fallback();
        return;
      }
      const response = await route.fetch();
      await route.fulfill({
        response,
        json: withoutDestination((await response.json()) as object),
      });
    });
    await page.route(isListRead, async (route) => {
      if (route.request().method() !== 'GET') {
        await route.fallback();
        return;
      }
      const response = await route.fetch();
      const { trips } = (await response.json()) as { trips: object[] };
      await route.fulfill({
        response,
        json: { trips: trips.map(withoutDestination) },
      });
    });

    // The page `/trips/<id>` of the web has the same path: only the api's.
    const [read] = await Promise.all([
      page.waitForResponse(
        (response) =>
          response.request().method() === 'GET' &&
          isTripRead(new URL(response.url())),
      ),
      page.reload(),
    ]);

    expect(read.status()).toBe(200);
    await expect(pageHeading(page, UNTITLED)).toBeVisible();
    await expect(
      page.getByText(DESTINATION_UNAVAILABLE, { exact: true }),
    ).toBeVisible();
    await expect(dayHeadings(page)).toHaveText(['Ngày 1', 'Ngày 2', 'Ngày 3']);
    // Not an error: the person can still change and delete the trip.
    await expect(loadAlert(page)).toHaveCount(0);
    await expect(page.getByText(NOT_FOUND, { exact: true })).toHaveCount(0);
    await expect(
      page.getByText(DA_LAT_DESTINATION, { exact: true }),
    ).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: EDIT, exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: DELETE, exact: true }),
    ).toBeVisible();

    await openTripList(page);
    const tripLink = page.getByRole('link', { name: UNTITLED, exact: true });
    await expect(tripLink).toBeVisible();
    await expect(tripLink).toHaveAttribute('href', `${TRIPS_PATH}/${tripId}`);
    const tripItem = page.getByRole('listitem').filter({ has: tripLink });
    await expect(tripItem).toContainText('3 ngày');
    await expect(tripItem.getByText(DA_LAT, { exact: true })).toHaveCount(0);
  });
});

test.describe('REQ-46-4 REQ-46-5 changing and deleting a trip', () => {
  test('REQ-46-4 REQ-46-5: the owner names the trip "Huế mùa xuân" (the heading is the new name and the destination line still reads "Thành phố Đà Lạt · Thành phố Đà Lạt, Tỉnh Lâm Đồng"), picks the start date 15/01/2027 in the calendar so day 2 reads "Ngày 2 · 16/01/2027", deletes it through the dialog, and the list is empty', async ({
    page,
  }) => {
    await createDaLatTrip(page);
    await expect(dayHeadings(page)).toHaveText(['Ngày 1', 'Ngày 2', 'Ngày 3']);

    // REQ-46-4: name the trip and set the start date. The trip has no name
    // yet, so the box opens empty: "Thành phố Đà Lạt" is the destination, not
    // a name.
    await page.getByRole('button', { name: EDIT, exact: true }).click();
    await expect(page.getByLabel(NAME_LABEL, { exact: true })).toHaveValue('');
    await page.getByLabel(NAME_LABEL, { exact: true }).fill('Huế mùa xuân');
    await pickDate(page, START_DATE_LABEL, JAN_15_2027);
    await expect(dateField(page, START_DATE_LABEL)).toHaveText('15/01/2027');
    const [patch] = await Promise.all([
      page.waitForResponse(isApiCall('PATCH', TRIP_URL)),
      page.getByRole('button', { name: SAVE, exact: true }).click(),
    ]);

    expect(patch.status()).toBe(200);
    await expect(
      page.getByRole('heading', {
        level: 1,
        name: 'Huế mùa xuân',
        exact: true,
      }),
    ).toBeVisible();
    await expect(dayHeadings(page)).toHaveText([
      'Ngày 1 · 15/01/2027',
      'Ngày 2 · 16/01/2027',
      'Ngày 3 · 17/01/2027',
    ]);
    // The destination is not the name: it stays, read from the map provider
    // for the answer of the change, and the old title is gone.
    await expect(
      page.getByText(DA_LAT_DESTINATION, { exact: true }),
    ).toBeVisible();
    await expect(pageHeading(page, DA_LAT)).toHaveCount(0);
    await expect(
      page.getByText(DESTINATION_UNAVAILABLE, { exact: true }),
    ).toHaveCount(0);

    // The same after a reload.
    await page.reload();
    await expect(pageHeading(page, 'Huế mùa xuân')).toBeVisible();
    await expect(
      page.getByText(DA_LAT_DESTINATION, { exact: true }),
    ).toBeVisible();

    // REQ-46-5: delete through the confirmation dialog.
    await page.getByRole('button', { name: DELETE, exact: true }).click();
    const dialog = page.getByRole('dialog', {
      name: DELETE_DIALOG,
      exact: true,
    });
    await expect(dialog).toBeVisible();
    const [remove] = await Promise.all([
      page.waitForResponse(isApiCall('DELETE', TRIP_URL)),
      dialog.getByRole('button', { name: DELETE_CONFIRM, exact: true }).click(),
    ]);

    expect(remove.status()).toBe(204);
    await openTripList(page);
    await expect(page.getByText(LIST_EMPTY, { exact: true })).toBeVisible();
    await expect(
      page.getByRole('link', { name: 'Huế mùa xuân', exact: true }),
    ).toHaveCount(0);
  });

  // Design decision "Unnamed trips in the web".
  test('REQ-46-4: in the edit form of an unnamed trip, "Tên chuyến đi" is empty; changing only "Số ngày" to 5 saves { dayCount: 5 } without a name error, and the heading stays "Thành phố Đà Lạt"', async ({
    page,
  }) => {
    await createUnnamedTrip(page);
    const patchBodies = recordPatchBodies(page);

    await page.getByRole('button', { name: EDIT, exact: true }).click();
    await expect(page.getByLabel(NAME_LABEL, { exact: true })).toHaveValue('');
    await page.getByLabel(DAY_COUNT_LABEL, { exact: true }).fill('5');
    await page.getByRole('button', { name: SAVE, exact: true }).click();

    await expect(dayHeadings(page)).toHaveText([
      'Ngày 1',
      'Ngày 2',
      'Ngày 3',
      'Ngày 4',
      'Ngày 5',
    ]);
    await expect(page.getByText(NAME_INVALID, { exact: true })).toHaveCount(0);
    // The form closed, and the name was not sent: the trip stays unnamed.
    await expect(
      page.getByRole('button', { name: SAVE, exact: true }),
    ).toHaveCount(0);
    expect(patchBodies).toEqual([{ dayCount: 5 }]);
    await expect(pageHeading(page, DA_LAT)).toBeVisible();
    await expect(
      page.getByText(DA_LAT_DESTINATION, { exact: true }),
    ).toBeVisible();
  });

  test('REQ-46-4: emptying "Tên chuyến đi" of the trip named "Huế mùa xuân" shows "Nhập tên chuyến đi (tối đa 100 ký tự)." and sends no PATCH; in the list the named trip shows "Thành phố Đà Lạt" under its name', async ({
    page,
  }) => {
    await createUnnamedTrip(page);
    await page.getByRole('button', { name: EDIT, exact: true }).click();
    await page.getByLabel(NAME_LABEL, { exact: true }).fill('Huế mùa xuân');
    const [named] = await Promise.all([
      page.waitForResponse(isApiCall('PATCH', TRIP_URL)),
      page.getByRole('button', { name: SAVE, exact: true }).click(),
    ]);
    expect(named.status()).toBe(200);
    await expect(pageHeading(page, 'Huế mùa xuân')).toBeVisible();
    const patchBodies = recordPatchBodies(page);

    await page.getByRole('button', { name: EDIT, exact: true }).click();
    const nameBox = page.getByLabel(NAME_LABEL, { exact: true });
    await expect(nameBox).toHaveValue('Huế mùa xuân');
    await nameBox.fill('');
    await page.getByRole('button', { name: SAVE, exact: true }).click();

    // A PATCH cannot clear a name: the form refuses and stays open.
    await expect(page.getByText(NAME_INVALID, { exact: true })).toBeVisible();
    await expect(nameBox).toHaveAttribute('aria-invalid', 'true');
    expect(patchBodies).toEqual([]);
    await expect(pageHeading(page, 'Huế mùa xuân')).toBeVisible();

    // The list: a trip with its own name also shows where it goes.
    await openTripList(page);
    const tripLink = page.getByRole('link', {
      name: 'Huế mùa xuân',
      exact: true,
    });
    await expect(tripLink).toBeVisible();
    await expect(
      page
        .getByRole('listitem')
        .filter({ has: tripLink })
        .getByText(DA_LAT, { exact: true }),
    ).toHaveCount(1);
    expect(patchBodies).toEqual([]);
  });
});

test.describe('REQ-46-7 the trips of a guest follow the sign-in', () => {
  test('REQ-46-7: a guest creates an unnamed trip to "Thành phố Đà Lạt", signs in with Google, and the trip is still listed under its destination "Thành phố Đà Lạt", also after a reload', async ({
    page,
  }) => {
    await createDaLatTrip(page);
    await openTripList(page);
    const tripLink = page.getByRole('link', { name: DA_LAT, exact: true });
    await expect(tripLink).toBeVisible();

    const [google] = await Promise.all([
      page.waitForResponse(isApiCall('POST', '/auth/google')),
      signInWithGoogle(page, newGoogleIdentity()),
    ]);

    expect(google.status()).toBe(200);
    await expect(
      page.getByRole('button', { name: ACCOUNT_BUTTON }),
    ).toBeVisible();
    await expect(tripLink).toBeVisible();

    await page.reload();

    await expect(
      page.getByRole('button', { name: ACCOUNT_BUTTON }),
    ).toBeVisible();
    await expect(tripLink).toBeVisible();
    await expect(
      page.getByRole('listitem').filter({ has: tripLink }),
    ).toContainText('3 ngày');
  });
});

// Review correction (design: "A reload never replaces a guest that may still
// exist"): a page starts a guest only when the session restore answered "no
// session". When the restore fails another way, the page shows its load error
// and "Thử lại" restores again; a new guest would orphan the person's trips.
test.describe('REQ-46-3 a session restore that fails never starts a new guest', () => {
  test('REQ-46-3: a guest with the trip "Thành phố Đà Lạt" reloads /trips while POST /auth/refresh answers 503: "Không tải được chuyến đi." shows, no POST /auth/guest is sent, and "Thử lại" with the api healthy lists the trip', async ({
    page,
  }) => {
    await createDaLatTrip(page);
    await openTripList(page);
    const tripLink = page.getByRole('link', { name: DA_LAT, exact: true });
    await expect(tripLink).toBeVisible();

    const guestCalls = recordCalls(
      page,
      'POST',
      (pathname) => pathname === GUEST_PATH,
    );
    const restoreApi = await failSessionRestore(page);
    const [refresh] = await Promise.all([
      page.waitForResponse(isApiCall('POST', REFRESH_PATH)),
      page.reload(),
    ]);

    expect(refresh.status()).toBe(503);
    await expect(loadAlert(page)).toBeVisible();
    await expect(
      loadAlert(page).getByRole('button', { name: RETRY, exact: true }),
    ).toBeVisible();
    // Neither the trips of another person nor "no trips" is shown.
    await expect(page.getByText(LIST_EMPTY, { exact: true })).toHaveCount(0);
    await expect(tripLink).toHaveCount(0);
    expect(guestCalls).toEqual([]);

    await restoreApi();
    const [retried] = await Promise.all([
      page.waitForResponse(isApiCall('POST', REFRESH_PATH)),
      loadAlert(page).getByRole('button', { name: RETRY, exact: true }).click(),
    ]);

    expect(retried.status()).toBe(200);
    await expect(tripLink).toBeVisible();
    await expect(
      page.getByRole('listitem').filter({ has: tripLink }),
    ).toContainText('3 ngày');
    await expect(loadAlert(page)).toHaveCount(0);
    expect(guestCalls).toEqual([]);
  });

  test('REQ-46-3: the same guest reloads the trip page while POST /auth/refresh answers 503: "Không tải được chuyến đi." shows in place of "Không tìm thấy chuyến đi.", no POST /auth/guest is sent, and "Thử lại" shows the trip', async ({
    page,
  }) => {
    await createDaLatTrip(page);
    const heading = page.getByRole('heading', {
      level: 1,
      name: DA_LAT,
      exact: true,
    });

    const guestCalls = recordCalls(
      page,
      'POST',
      (pathname) => pathname === GUEST_PATH,
    );
    const restoreApi = await failSessionRestore(page);
    const [refresh] = await Promise.all([
      page.waitForResponse(isApiCall('POST', REFRESH_PATH)),
      page.reload(),
    ]);

    expect(refresh.status()).toBe(503);
    await expect(loadAlert(page)).toBeVisible();
    await expect(page.getByText(NOT_FOUND, { exact: true })).toHaveCount(0);
    await expect(heading).toHaveCount(0);
    expect(guestCalls).toEqual([]);

    await restoreApi();
    await loadAlert(page)
      .getByRole('button', { name: RETRY, exact: true })
      .click();

    await expect(heading).toBeVisible();
    await expect(dayHeadings(page)).toHaveText(['Ngày 1', 'Ngày 2', 'Ngày 3']);
    expect(guestCalls).toEqual([]);
  });
});

// OpenSpec change trips-city-destination. Typing a city, and the list laid
// over the page.
test.describe('REQ-46-10 the destination box offers cities', () => {
  test('REQ-46-10: typing "đà lạt" sends one search with q "đà lạt" and type "city", and lists 1 option, "Thành phố Đà Lạt" with "Thành phố Đà Lạt, Tỉnh Lâm Đồng", and the line "Dữ liệu địa điểm từ VietMap"', async ({
    page,
  }) => {
    const searches = recordSearches(page);
    await page.goto('/');

    await destinationBox(page).fill('đà lạt');

    await expect(daLatOption(page)).toBeVisible();
    await expect(daLatOption(page)).toHaveAccessibleDescription(DA_LAT_ADDRESS);
    await expect(page.getByRole('option')).toHaveCount(1);
    await expect(page.getByRole('listbox')).toHaveCount(1);
    await expect(page.getByText(ATTRIBUTION, { exact: true })).toBeVisible();
    await expect(page.getByText(NO_PLACES, { exact: true })).toHaveCount(0);
    // Neither a café nor a market: only cities.
    await expect(
      page.getByRole('option', { name: 'Chợ Đà Lạt', exact: true }),
    ).toHaveCount(0);
    expect(searches).toEqual([{ q: 'đà lạt', type: 'city' }]);
  });

  test('REQ-46-10: on a window of 1280 by 900, with the notice "Đăng nhập để lưu" already shown, the list of "đà lạt" opens under the box and the top edges of "Bạn muốn đi đâu?" and "Bắt đầu lên kế hoạch" stay within 1 px of where they were just before it opened', async ({
    page,
  }) => {
    const tops = (box: { y: number } | null): number => box?.y ?? Number.NaN;
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/');
    await expect(submitButton(page)).toBeVisible();

    // The first search starts the guest session: its notice appears above the
    // page and moves the form once (REQ-13-1). That is not the list.
    await destinationBox(page).fill('đà lạt');
    await expect(daLatOption(page)).toBeVisible();
    await expect(
      page.getByRole('alert').filter({ hasText: SAVE_BANNER_TITLE }),
    ).toBeVisible();

    // Notice shown, list closed: the measure "just before the list opened".
    await destinationBox(page).fill('');
    await expect(page.getByRole('option')).toHaveCount(0);
    await expect(page.getByText(ATTRIBUTION, { exact: true })).toHaveCount(0);
    const boxBefore = await destinationBox(page).boundingBox();
    const submitBefore = await submitButton(page).boundingBox();

    await destinationBox(page).fill('đà lạt');
    await expect(daLatOption(page)).toBeVisible();
    await expect(page.getByText(ATTRIBUTION, { exact: true })).toBeVisible();
    await expect(
      page.getByRole('alert').filter({ hasText: SAVE_BANNER_TITLE }),
    ).toBeVisible();

    const boxAfter = await destinationBox(page).boundingBox();
    const submitAfter = await submitButton(page).boundingBox();
    const option = await daLatOption(page).boundingBox();
    expect(boxBefore).not.toBeNull();
    expect(submitBefore).not.toBeNull();
    expect(Math.abs(tops(boxAfter) - tops(boxBefore))).toBeLessThanOrEqual(1);
    expect(
      Math.abs(tops(submitAfter) - tops(submitBefore)),
    ).toBeLessThanOrEqual(1);
    // Under the box, not above it.
    expect(tops(option)).toBeGreaterThanOrEqual(
      tops(boxAfter) + (boxAfter?.height ?? Number.NaN) - 1,
    );
  });

  test('REQ-46-10: typing "cầu rồng" (a bridge, not a city) shows "Không tìm thấy địa điểm" and no option', async ({
    page,
  }) => {
    const searches = recordSearches(page);
    await page.goto('/');

    await destinationBox(page).fill('cầu rồng');

    await expect(page.getByText(NO_PLACES, { exact: true })).toBeVisible();
    await expect(page.getByRole('option')).toHaveCount(0);
    expect(searches).toEqual([{ q: 'cầu rồng', type: 'city' }]);
  });
});

test.describe('REQ-46-11 dates are picked in a calendar', () => {
  test('REQ-46-11: with "Ngày đi (không bắt buộc)" 15/01/2027, the calendar of "Ngày về (không bắt buộc)" has 14 January 2027 and 1 January 2027 disabled and 15 and 16 January 2027 enabled, and pressing the 14th picks nothing', async ({
    page,
  }) => {
    await page.goto('/');
    await pickDate(page, START_DATE_LABEL, JAN_15_2027);
    await expect(dateField(page, START_DATE_LABEL)).toHaveText('15/01/2027');

    const calendar = await openCalendar(page, END_DATE_LABEL, JAN_15_2027);
    const day = (number: number): Locator =>
      dayButton(calendar, { year: 2027, month: 1, day: number });

    await expect(day(14)).toBeDisabled();
    await expect(day(1)).toBeDisabled();
    await expect(day(15)).toBeEnabled();
    await expect(day(16)).toBeEnabled();

    // A disabled day does not answer a press: nothing is picked.
    await day(14).click({ force: true });
    await expect(calendar).toBeVisible();
    await expect(dateField(page, END_DATE_LABEL)).toHaveText(DATE_PLACEHOLDER);
  });

  test('REQ-46-11: "Xoá ngày đi" on a field that shows "15/01/2027" brings back "Chọn ngày" and the box "Số ngày"; with both dates cleared a trip of 2 days is created without a start date', async ({
    page,
  }) => {
    const createCalls = recordCreateCalls(page);
    const clearStart = page.getByRole('button', {
      name: CLEAR_START_DATE,
      exact: true,
    });
    const clearEnd = page.getByRole('button', {
      name: CLEAR_END_DATE,
      exact: true,
    });
    await pickDaLat(page);
    // No date yet: nothing to clear.
    await expect(clearStart).toHaveCount(0);
    await expect(clearEnd).toHaveCount(0);
    await pickDate(page, START_DATE_LABEL, JAN_15_2027);
    await pickDate(page, END_DATE_LABEL, JAN_17_2027);
    await expect(dateField(page, START_DATE_LABEL)).toHaveText('15/01/2027');
    await expect(page.getByText('3 ngày', { exact: true })).toBeVisible();
    await expect(dayCountBox(page)).toHaveCount(0);

    await clearStart.click();

    await expect(dateField(page, START_DATE_LABEL)).toHaveText(
      DATE_PLACEHOLDER,
    );
    await expect(clearStart).toHaveCount(0);
    await expect(dayCountBox(page)).toBeVisible();
    await expect(page.getByText('3 ngày', { exact: true })).toHaveCount(0);
    // The other date is untouched.
    await expect(dateField(page, END_DATE_LABEL)).toHaveText('17/01/2027');

    await clearEnd.click();

    await expect(dateField(page, END_DATE_LABEL)).toHaveText(DATE_PLACEHOLDER);
    await expect(clearEnd).toHaveCount(0);
    await dayCountBox(page).fill('2');
    await submitButton(page).click();
    await expect(page).toHaveURL(TRIP_URL);
    await expect(dayHeadings(page)).toHaveText(['Ngày 1', 'Ngày 2']);
    expect(createCalls.map((body) => JSON.parse(body) as unknown)).toEqual([
      { destinationPlaceId: DA_LAT_PLACE_ID, dayCount: 2 },
    ]);
  });

  test('REQ-46-11: in the edit form of a trip of 3 days without a start date, picking 15 January 2027 for "Ngày đi (không bắt buộc)" and "Lưu" sends PATCH { "startDate": "2027-01-15" } and the page shows "Ngày 1 · 15/01/2027" to "Ngày 3 · 17/01/2027"', async ({
    page,
  }) => {
    await createDaLatTrip(page);
    const patchBodies = recordPatchBodies(page);

    await page.getByRole('button', { name: EDIT, exact: true }).click();
    await expect(dateField(page, START_DATE_LABEL)).toHaveText(
      DATE_PLACEHOLDER,
    );
    await pickDate(page, START_DATE_LABEL, JAN_15_2027);
    await expect(dateField(page, START_DATE_LABEL)).toHaveText('15/01/2027');
    const [patch] = await Promise.all([
      page.waitForResponse(isApiCall('PATCH', TRIP_URL)),
      page.getByRole('button', { name: SAVE, exact: true }).click(),
    ]);

    expect(patch.status()).toBe(200);
    await expect(dayHeadings(page)).toHaveText([
      'Ngày 1 · 15/01/2027',
      'Ngày 2 · 16/01/2027',
      'Ngày 3 · 17/01/2027',
    ]);
    expect(patchBodies).toEqual([{ startDate: '2027-01-15' }]);
    await expect(pageHeading(page, DA_LAT)).toBeVisible();

    // The edit form opens again with the saved date, which can be cleared.
    await page.getByRole('button', { name: EDIT, exact: true }).click();
    await expect(dateField(page, START_DATE_LABEL)).toHaveText('15/01/2027');
    await expect(
      page.getByRole('button', { name: CLEAR_START_DATE, exact: true }),
    ).toBeVisible();
  });

  // Replaces the e2e that typed 01/01/0001 in the native date box (design,
  // risk "The edit form can no longer produce a date out of range"): a start
  // date is from 2000-01-01 to 2100-12-31 (REQ-46-2), and the calendar offers
  // no day outside it.
  test('REQ-46-11 REQ-46-2: the calendar of the edit form offers the years 2000 to 2100 only: on January 2000 "Tháng trước" is disabled and 1 January 2000 can be picked, on December 2100 "Tháng sau" is disabled and 31 December 2100 can be picked; no PATCH is sent', async ({
    page,
  }) => {
    await createDaLatTrip(page);
    const patchCalls = recordCalls(page, 'PATCH', (pathname) =>
      TRIP_URL.test(pathname),
    );
    await page.getByRole('button', { name: EDIT, exact: true }).click();

    const calendar = await openCalendar(page, START_DATE_LABEL, {
      year: 2000,
      month: 1,
    });
    const yearBox = calendar.getByRole('combobox', {
      name: YEAR_DROPDOWN,
      exact: true,
    });
    const monthBox = calendar.getByRole('combobox', {
      name: MONTH_DROPDOWN,
      exact: true,
    });
    const previousMonth = calendar.getByRole('button', {
      name: PREVIOUS_MONTH,
      exact: true,
    });
    const nextMonth = calendar.getByRole('button', {
      name: NEXT_MONTH,
      exact: true,
    });

    await expect(yearBox.getByRole('option')).toHaveText(CALENDAR_YEARS);
    await expect(previousMonth).toBeDisabled();
    await expect(nextMonth).toBeEnabled();
    await expect(
      dayButton(calendar, { year: 2000, month: 1, day: 1 }),
    ).toBeEnabled();

    await yearBox.selectOption('2100');
    await monthBox.selectOption('11');

    await expect(nextMonth).toBeDisabled();
    await expect(previousMonth).toBeEnabled();
    await expect(
      dayButton(calendar, { year: 2100, month: 12, day: 31 }),
    ).toBeEnabled();

    // "Tháng trước" goes to November 2100.
    await previousMonth.click();
    await expect(monthBox).toHaveValue('10');
    await expect(yearBox).toHaveValue('2100');

    await page.keyboard.press('Escape');
    await expect(calendar).toHaveCount(0);
    await expect(dateField(page, START_DATE_LABEL)).toHaveText(
      DATE_PLACEHOLDER,
    );
    await expect(
      page.getByText(START_DATE_INVALID, { exact: true }),
    ).toHaveCount(0);
    expect(patchCalls).toEqual([]);
  });
});

test.describe('REQ-46-3 a trip that is not found', () => {
  test('REQ-46-3: /trips/3f2b8c1e-5d4a-4e6f-9a7b-1c2d3e4f5a6b shows "Không tìm thấy chuyến đi." with a link back to the list', async ({
    page,
  }) => {
    await page.goto(`/trips/${UNKNOWN_TRIP_ID}`);

    await expect(page.getByText(NOT_FOUND, { exact: true })).toBeVisible();
    await expect(
      page.getByRole('link', { name: BACK_TO_LIST, exact: true }),
    ).toHaveAttribute('href', TRIPS_PATH);
    await expect(page.getByRole('heading', { level: 2 })).toHaveCount(0);
  });
});
