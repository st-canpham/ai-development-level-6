import { inspect } from 'node:util';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MapProviderError } from './map-provider.interface';
import {
  VIETMAP_AUTOCOMPLETE_URL,
  VIETMAP_PLACE_URL,
  VIETMAP_TIMEOUT_MS,
  VietmapMapProvider,
} from './vietmap-map.provider';

// OpenSpec change add-place-search (PBI-11): the VietMap adapter of the map
// port. `fetch` is always the stub given to the constructor, so VietMap is
// never called.

const KEY = 'test-services-key';
const QUOTA_TEXT = 'Your request is limited';
const DA_NANG_CENTRE = { lat: 16.0471, lng: 108.2208 };
const CAU_RONG_REF = 'auto:RAkPcicm-Z3d_NQ';
/** Field names of VietMap answers (snake case, as VietMap sends them). */
const REF_ID = 'ref_id';
const ENTRY_POINTS = 'entry_points';

/** Shaped like the items of the Autocomplete v4 docs (`display_type=1`). */
const AUTOCOMPLETE_ANSWER = [
  {
    [REF_ID]: 'auto:RAkPcicm-Z3d_NQ',
    distance: 1.5512,
    address: 'Phường Hải Châu,Thành Phố Đà Nẵng',
    name: 'Cầu Rồng',
    display: 'Cầu Rồng,Phường Hải Châu,Thành Phố Đà Nẵng',
    boundaries: [
      { type: 2, id: 9001, name: 'Hải Châu', prefix: 'Phường' },
      { type: 0, id: 48, name: 'Đà Nẵng', prefix: 'Thành Phố' },
    ],
    categories: ['2003'],
    [ENTRY_POINTS]: [],
  },
  {
    [REF_ID]: 'auto:Q2FmZV9Sb25n-42',
    distance: 1.6034,
    address: 'Phường An Hải,Thành Phố Đà Nẵng',
    name: 'Cà Phê Cầu Rồng',
    display: 'Cà Phê Cầu Rồng,Phường An Hải,Thành Phố Đà Nẵng',
    boundaries: [],
    categories: ['1002'],
    [ENTRY_POINTS]: [],
  },
];

/** The Place v4 answers of the spec scenarios (REQ-11-7). */
const CAU_RONG_ANSWER = {
  display: 'Cầu Rồng,Phường Hải Châu,Thành Phố Đà Nẵng',
  name: 'Cầu Rồng',
  address: '',
  lat: 16.0611,
  lng: 108.2272,
};
const STREET_ADDRESS_ANSWER = {
  display: '197 Đường Trần Phú,Phường Chợ Quán,Thành Phố Hồ Chí Minh',
  name: '',
  address: '197 Đường Trần Phú',
  lat: 10.759222947000069,
  lng: 106.67590269100003,
};

const WARD_ONLY_ANSWER = {
  display: 'Phường Hải Châu,Thành Phố Đà Nẵng',
  name: '',
  address: '',
  lat: 16.0611,
  lng: 108.2272,
};

type FetchInput = Parameters<typeof fetch>[0];
type FetchInit = Parameters<typeof fetch>[1];

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

const text = (body: string, status: number): Response =>
  new Response(body, { status, headers: { 'content-type': 'text/plain' } });

/** A `fetch` that answers every call with a new copy of one answer. */
const answering = (answer: () => Response) =>
  vi.fn<typeof fetch>(() => Promise.resolve(answer()));

/** What the adapter asked `fetch` for: method, URL without query, parameters. */
const describeCall = (input: FetchInput, init: FetchInit) => {
  const url = new URL(input instanceof Request ? input.url : String(input));
  const method = input instanceof Request ? input.method : init?.method;
  return {
    method: method ?? 'GET',
    url: `${url.origin}${url.pathname}`,
    parameters: [...url.searchParams.entries()].sort(([a], [b]) =>
      a.localeCompare(b),
    ),
  };
};

const describeCalls = (fetchFn: ReturnType<typeof answering>) =>
  fetchFn.mock.calls.map(([input, init]) => describeCall(input, init));

const signalOf = (input: FetchInput, init: FetchInit): AbortSignal | null =>
  (input instanceof Request ? input.signal : init?.signal) ?? null;

/** The rejection of a promise, or a failure when it resolves. */
const rejectionOf = async (promise: Promise<unknown>): Promise<unknown> => {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error('expected the promise to reject');
};

/** Everything an error shows when it is logged: message, stack, cause, fields. */
const shownBy = (error: unknown): string =>
  [
    inspect(error, { depth: 10, showHidden: true }),
    error instanceof Error ? error.message : '',
    error instanceof Error ? (error.stack ?? '') : '',
    JSON.stringify(error),
  ].join('\n');

const expectSafeProviderError = (error: unknown): void => {
  expect(error).toBeInstanceOf(MapProviderError);
  const shown = shownBy(error);
  expect(shown).not.toContain(KEY);
  expect(shown).not.toContain(QUOTA_TEXT);
  expect(shown).not.toContain('maps.vietmap.vn');
};

/**
 * `AbortSignal.timeout()` keeps its own clock, which fake timers do not move.
 * This stand-in aborts through `setTimeout`, so the fake clock drives the
 * adapter's timeout whether it uses `AbortSignal.timeout()` or its own timer.
 */
const useFakeClock = (): void => {
  vi.useFakeTimers();
  vi.spyOn(AbortSignal, 'timeout').mockImplementation((milliseconds) => {
    const controller = new AbortController();
    setTimeout(() => {
      controller.abort(new DOMException('Timed out', 'TimeoutError'));
    }, milliseconds);
    return controller.signal;
  });
};

/**
 * A `fetch` like the real one for a slow server: it answers after `delayMs`
 * (never when `null`) and rejects as soon as the signal of the call aborts.
 */
const slowFetch = (delayMs: number | null, answer: () => Response) =>
  vi.fn<typeof fetch>(
    (input, init) =>
      new Promise<Response>((resolve, reject) => {
        const signal = signalOf(input, init);
        signal?.addEventListener('abort', () => {
          reject(
            signal.reason instanceof Error
              ? signal.reason
              : new DOMException('Aborted', 'AbortError'),
          );
        });
        if (delayMs !== null) {
          setTimeout(() => {
            resolve(answer());
          }, delayMs);
        }
      }),
  );

/** Follows a promise without leaving its rejection unhandled. */
const track = <T>(promise: Promise<T>) => {
  const state: { status: 'pending' | 'resolved' | 'rejected'; value: unknown } =
    { status: 'pending', value: undefined };
  void promise.then(
    (value) => {
      state.status = 'resolved';
      state.value = value;
    },
    (error: unknown) => {
      state.status = 'rejected';
      state.value = error;
    },
  );
  return state;
};

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('REQ-11-7 VietMap endpoints', () => {
  it('REQ-11-7: Autocomplete v4 and Place v4 on maps.vietmap.vn, with a timeout of 5000 ms (REQ-11-4)', () => {
    expect({
      VIETMAP_AUTOCOMPLETE_URL,
      VIETMAP_PLACE_URL,
      VIETMAP_TIMEOUT_MS,
    }).toEqual({
      VIETMAP_AUTOCOMPLETE_URL: 'https://maps.vietmap.vn/api/autocomplete/v4',
      VIETMAP_PLACE_URL: 'https://maps.vietmap.vn/api/place/v4',
      VIETMAP_TIMEOUT_MS: 5000,
    });
  });
});

describe('REQ-11-7 VietmapMapProvider.autocompletePlaces request and mapping', () => {
  it('REQ-11-7: sends one GET to autocomplete/v4 with exactly apikey, text, focus and display_type=1', async () => {
    const fetchFn = answering(() => json(AUTOCOMPLETE_ANSWER));
    const provider = new VietmapMapProvider(KEY, fetchFn);

    await provider.autocompletePlaces({
      query: 'cầu rồng',
      near: DA_NANG_CENTRE,
    });

    expect(describeCalls(fetchFn)).toEqual([
      {
        method: 'GET',
        url: 'https://maps.vietmap.vn/api/autocomplete/v4',
        parameters: [
          ['apikey', 'test-services-key'],
          ['display_type', '1'],
          ['focus', '16.0471,108.2208'],
          ['text', 'cầu rồng'],
        ],
      },
    ]);
  });

  it('REQ-11-7: sends the key it was built with, and text with "&", "=" and "#" as one parameter', async () => {
    const fetchFn = answering(() => json([]));
    const provider = new VietmapMapProvider('another-key', fetchFn);

    await provider.autocompletePlaces({
      query: 'cà phê & trà=sữa #1?',
      near: { lat: -33.5, lng: -70.25 },
    });

    expect(describeCalls(fetchFn)).toEqual([
      {
        method: 'GET',
        url: 'https://maps.vietmap.vn/api/autocomplete/v4',
        parameters: [
          ['apikey', 'another-key'],
          ['display_type', '1'],
          ['focus', '-33.5,-70.25'],
          ['text', 'cà phê & trà=sữa #1?'],
        ],
      },
    ]);
  });

  it('REQ-11-7: maps ref_id to placeId, name to name and address to address, in the order of the answer', async () => {
    const provider = new VietmapMapProvider(
      KEY,
      answering(() => json(AUTOCOMPLETE_ANSWER)),
    );

    await expect(
      provider.autocompletePlaces({ query: 'cầu rồng', near: DA_NANG_CENTRE }),
    ).resolves.toEqual([
      {
        placeId: 'auto:RAkPcicm-Z3d_NQ',
        name: 'Cầu Rồng',
        address: 'Phường Hải Châu,Thành Phố Đà Nẵng',
      },
      {
        placeId: 'auto:Q2FmZV9Sb25n-42',
        name: 'Cà Phê Cầu Rồng',
        address: 'Phường An Hải,Thành Phố Đà Nẵng',
      },
    ]);
  });

  it('REQ-11-7: skips items whose ref_id or name is missing or ""', async () => {
    const provider = new VietmapMapProvider(
      KEY,
      answering(() =>
        json([
          { [REF_ID]: 'auto:first', name: 'Cầu Rồng', address: 'A' },
          { [REF_ID]: '', name: 'No reference', address: 'B' },
          { name: 'Reference missing', address: 'C' },
          { [REF_ID]: 'auto:no-name', name: '', address: 'D' },
          { [REF_ID]: 'auto:name-missing', address: 'E' },
          { [REF_ID]: 'auto:last', name: 'Cầu Sông Hàn', address: 'F' },
        ]),
      ),
    );

    await expect(
      provider.autocompletePlaces({ query: 'cầu', near: DA_NANG_CENTRE }),
    ).resolves.toEqual([
      { placeId: 'auto:first', name: 'Cầu Rồng', address: 'A' },
      { placeId: 'auto:last', name: 'Cầu Sông Hàn', address: 'F' },
    ]);
  });

  it('REQ-11-7: returns all 10 items of an answer in order (the service cuts the list to 5)', async () => {
    const items = Array.from({ length: 10 }, (_unused, index) => ({
      [REF_ID]: `auto:item-${index}`,
      name: `Bảo tàng ${index}`,
      address: `Phường ${index},Thành Phố Đà Nẵng`,
      display: `Bảo tàng ${index},Phường ${index},Thành Phố Đà Nẵng`,
    }));
    const provider = new VietmapMapProvider(
      KEY,
      answering(() => json(items)),
    );

    const found = await provider.autocompletePlaces({
      query: 'bảo tàng',
      near: DA_NANG_CENTRE,
    });

    expect(found).toEqual(
      items.map((item) => ({
        placeId: item[REF_ID],
        name: item.name,
        address: item.address,
      })),
    );
  });

  it('REQ-11-7: an empty answer is no suggestions', async () => {
    const provider = new VietmapMapProvider(
      KEY,
      answering(() => json([])),
    );

    await expect(
      provider.autocompletePlaces({ query: 'zzqx', near: DA_NANG_CENTRE }),
    ).resolves.toEqual([]);
  });
});

describe('REQ-11-7 VietmapMapProvider.getPlace request and mapping', () => {
  it('REQ-11-7: sends one GET to place/v4 with exactly apikey and refid', async () => {
    const fetchFn = answering(() => json(CAU_RONG_ANSWER));
    const provider = new VietmapMapProvider(KEY, fetchFn);

    await provider.getPlace(CAU_RONG_REF);

    expect(describeCalls(fetchFn)).toEqual([
      {
        method: 'GET',
        url: 'https://maps.vietmap.vn/api/place/v4',
        parameters: [
          ['apikey', 'test-services-key'],
          ['refid', 'auto:RAkPcicm-Z3d_NQ'],
        ],
      },
    ]);
  });

  it('REQ-11-7: maps the answer to the requested placeId, name, display as address, and lat, lng', async () => {
    const provider = new VietmapMapProvider(
      KEY,
      answering(() => json(CAU_RONG_ANSWER)),
    );

    await expect(provider.getPlace(CAU_RONG_REF)).resolves.toEqual({
      placeId: 'auto:RAkPcicm-Z3d_NQ',
      name: 'Cầu Rồng',
      address: 'Cầu Rồng,Phường Hải Châu,Thành Phố Đà Nẵng',
      location: { lat: 16.0611, lng: 108.2272 },
    });
  });

  it('REQ-11-7: a street address without a place name ("") is named by its address', async () => {
    const provider = new VietmapMapProvider(
      KEY,
      answering(() => json(STREET_ADDRESS_ANSWER)),
    );

    await expect(provider.getPlace('auto:street-197')).resolves.toEqual({
      placeId: 'auto:street-197',
      name: '197 Đường Trần Phú',
      address: '197 Đường Trần Phú,Phường Chợ Quán,Thành Phố Hồ Chí Minh',
      location: { lat: 10.759222947000069, lng: 106.67590269100003 },
    });
  });

  it('REQ-11-7: a place with neither a name nor a street address ("" and "") is named by its display text', async () => {
    const provider = new VietmapMapProvider(
      KEY,
      answering(() => json(WARD_ONLY_ANSWER)),
    );

    await expect(provider.getPlace('auto:ward-hai-chau')).resolves.toEqual({
      placeId: 'auto:ward-hai-chau',
      name: 'Phường Hải Châu,Thành Phố Đà Nẵng',
      address: 'Phường Hải Châu,Thành Phố Đà Nẵng',
      location: { lat: 16.0611, lng: 108.2272 },
    });
  });

  it('REQ-11-7: keeps a location of 0, 0 (a number, not a missing value)', async () => {
    const provider = new VietmapMapProvider(
      KEY,
      answering(() => json({ ...CAU_RONG_ANSWER, lat: 0, lng: 0 })),
    );

    await expect(provider.getPlace(CAU_RONG_REF)).resolves.toEqual({
      placeId: 'auto:RAkPcicm-Z3d_NQ',
      name: 'Cầu Rồng',
      address: 'Cầu Rồng,Phường Hải Châu,Thành Phố Đà Nẵng',
      location: { lat: 0, lng: 0 },
    });
  });

  it.each([
    ['HTTP 400', () => json({ message: 'Bad Request' }, 400)],
    ['HTTP 404', () => text('', 404)],
    ['a lat that is text', () => json({ ...CAU_RONG_ANSWER, lat: '16.0611' })],
    ['a lng that is text', () => json({ ...CAU_RONG_ANSWER, lng: '108.2272' })],
    ['a lat of null', () => json({ ...CAU_RONG_ANSWER, lat: null })],
    ['no lat and no lng', () => json({ display: '', name: '', address: '' })],
    [
      'no lng',
      () => json({ display: 'Cầu Rồng', name: 'Cầu Rồng', lat: 16.0611 }),
    ],
  ])(
    'REQ-11-7: VietMap does not know the place (%s): null',
    async (_label, answer) => {
      const fetchFn = answering(answer);
      const provider = new VietmapMapProvider(KEY, fetchFn);

      await expect(provider.getPlace(CAU_RONG_REF)).resolves.toBeNull();
      expect(fetchFn).toHaveBeenCalledTimes(1);
    },
  );
});

describe('REQ-11-4 VietmapMapProvider failures', () => {
  it.each([
    ['HTTP 500', () => json({ error: 'Internal Server Error' }, 500)],
    ['HTTP 503', () => text('Service Unavailable', 503)],
    ['HTTP 423 "Your request is limited"', () => text(QUOTA_TEXT, 423)],
    ['HTTP 401 with an empty body', () => text('', 401)],
    ['HTTP 400', () => json({ message: 'Bad Request' }, 400)],
    ['HTTP 404', () => text('', 404)],
    ['HTTP 200 with a body that is not JSON', () => text(QUOTA_TEXT, 200)],
    ['HTTP 200 with an empty body', () => text('', 200)],
    ['HTTP 200 with a JSON object', () => json({ data: AUTOCOMPLETE_ANSWER })],
    ['HTTP 200 with JSON null', () => json(null)],
    ['HTTP 200 with a JSON text', () => json(QUOTA_TEXT)],
  ])(
    'REQ-11-4: autocomplete answered with %s rejects with a MapProviderError that holds no key and no provider text',
    async (_label, answer) => {
      const provider = new VietmapMapProvider(KEY, answering(answer));

      const error = await rejectionOf(
        provider.autocompletePlaces({ query: 'cầu', near: DA_NANG_CENTRE }),
      );

      expectSafeProviderError(error);
    },
  );

  it.each([
    ['HTTP 500', () => json({ error: 'Internal Server Error' }, 500)],
    ['HTTP 423 "Your request is limited"', () => text(QUOTA_TEXT, 423)],
    ['HTTP 401 with an empty body', () => text('', 401)],
    ['HTTP 200 with a body that is not JSON', () => text(QUOTA_TEXT, 200)],
  ])(
    'REQ-11-4: a place call answered with %s rejects with a MapProviderError that holds no key and no provider text',
    async (_label, answer) => {
      const provider = new VietmapMapProvider(KEY, answering(answer));

      const error = await rejectionOf(provider.getPlace(CAU_RONG_REF));

      expectSafeProviderError(error);
    },
  );

  it('REQ-11-4: a network failure before any answer rejects with a MapProviderError, without the request URL or key', async () => {
    // What a failed `fetch` can carry: the URL with the key, in its cause.
    const networkError = () =>
      new TypeError('fetch failed', {
        cause: new Error(
          `getaddrinfo ENOTFOUND maps.vietmap.vn (${VIETMAP_AUTOCOMPLETE_URL}?apikey=${KEY})`,
        ),
      });
    const provider = new VietmapMapProvider(
      KEY,
      vi.fn<typeof fetch>(() => Promise.reject(networkError())),
    );

    const fromAutocomplete = await rejectionOf(
      provider.autocompletePlaces({ query: 'cầu', near: DA_NANG_CENTRE }),
    );
    const fromPlace = await rejectionOf(provider.getPlace(CAU_RONG_REF));

    expectSafeProviderError(fromAutocomplete);
    expectSafeProviderError(fromPlace);
  });

  it('REQ-11-4: a fetch that throws at once rejects with a MapProviderError', async () => {
    const provider = new VietmapMapProvider(
      KEY,
      vi.fn<typeof fetch>(() => {
        throw new TypeError(`Invalid URL with apikey=${KEY}`);
      }),
    );

    const error = await rejectionOf(
      provider.autocompletePlaces({ query: 'cầu', near: DA_NANG_CENTRE }),
    );

    expectSafeProviderError(error);
  });
});

describe('REQ-11-4 VietmapMapProvider timeout of 5000 ms', () => {
  it('REQ-11-4: an autocomplete answer at 4999 ms is returned', async () => {
    useFakeClock();
    const fetchFn = slowFetch(4999, () => json(AUTOCOMPLETE_ANSWER));
    const provider = new VietmapMapProvider(KEY, fetchFn);

    const call = track(
      provider.autocompletePlaces({ query: 'cầu rồng', near: DA_NANG_CENTRE }),
    );
    await vi.advanceTimersByTimeAsync(4998);
    expect(call.status).toBe('pending');
    await vi.advanceTimersByTimeAsync(1);

    expect(call).toEqual({
      status: 'resolved',
      value: [
        {
          placeId: 'auto:RAkPcicm-Z3d_NQ',
          name: 'Cầu Rồng',
          address: 'Phường Hải Châu,Thành Phố Đà Nẵng',
        },
        {
          placeId: 'auto:Q2FmZV9Sb25n-42',
          name: 'Cà Phê Cầu Rồng',
          address: 'Phường An Hải,Thành Phố Đà Nẵng',
        },
      ],
    });
    const [input, init] = fetchFn.mock.calls[0] ?? [''];
    expect(signalOf(input, init)?.aborted).toBe(false);
  });

  it('REQ-11-4: an autocomplete call without an answer is aborted at 5000 ms, not at 4999 ms, and rejects with a MapProviderError', async () => {
    useFakeClock();
    const fetchFn = slowFetch(null, () => json(AUTOCOMPLETE_ANSWER));
    const provider = new VietmapMapProvider(KEY, fetchFn);

    const call = track(
      provider.autocompletePlaces({ query: 'cầu rồng', near: DA_NANG_CENTRE }),
    );
    await vi.advanceTimersByTimeAsync(4999);
    const [input, init] = fetchFn.mock.calls[0] ?? [''];
    const signal = signalOf(input, init);
    const at4999 = { status: call.status, aborted: signal?.aborted };
    await vi.advanceTimersByTimeAsync(1);

    expect(at4999).toEqual({ status: 'pending', aborted: false });
    expect(signal?.aborted).toBe(true);
    expect(call.status).toBe('rejected');
    expectSafeProviderError(call.value);
  });

  it('REQ-11-4: a place answer at 4999 ms is returned, and a place call without an answer is aborted at 5000 ms', async () => {
    useFakeClock();
    const inTime = new VietmapMapProvider(
      KEY,
      slowFetch(4999, () => json(CAU_RONG_ANSWER)),
    );
    const neverFetch = slowFetch(null, () => json(CAU_RONG_ANSWER));
    const never = new VietmapMapProvider(KEY, neverFetch);

    const answered = track(inTime.getPlace(CAU_RONG_REF));
    const unanswered = track(never.getPlace(CAU_RONG_REF));
    await vi.advanceTimersByTimeAsync(4999);
    const at4999 = {
      answered: answered.status,
      unanswered: unanswered.status,
    };
    await vi.advanceTimersByTimeAsync(1);

    expect(at4999).toEqual({ answered: 'resolved', unanswered: 'pending' });
    expect(answered.value).toEqual({
      placeId: 'auto:RAkPcicm-Z3d_NQ',
      name: 'Cầu Rồng',
      address: 'Cầu Rồng,Phường Hải Châu,Thành Phố Đà Nẵng',
      location: { lat: 16.0611, lng: 108.2272 },
    });
    expect(unanswered.status).toBe('rejected');
    expectSafeProviderError(unanswered.value);
    const [input, init] = neverFetch.mock.calls[0] ?? [''];
    expect(signalOf(input, init)?.aborted).toBe(true);
  });

  it('REQ-11-4: an answer whose body cannot be read in time (aborted while reading) rejects with a MapProviderError', async () => {
    const aborted = new DOMException('Timed out', 'TimeoutError');
    const brokenBody = new Response(
      new ReadableStream<Uint8Array>({
        start: (controller) => {
          controller.error(aborted);
        },
      }),
      { status: 200 },
    );
    const provider = new VietmapMapProvider(
      KEY,
      vi.fn<typeof fetch>(() => Promise.resolve(brokenBody)),
    );

    const error = await rejectionOf(
      provider.autocompletePlaces({ query: 'cầu', near: DA_NANG_CENTRE }),
    );

    expectSafeProviderError(error);
  });
});

// OpenSpec change trips-city-destination (PBI-46): the city search of the
// VietMap adapter. One call with `layers=CITY,DIST` and `display_type=2` (the
// 3-level address), then the first entry of `boundaries` decides whether an
// item is a city, and of the cities the first is kept and each later one only
// when its name holds the text (lower case, no diacritics, "đ" as "d").

/** An entry of `boundaries`, with VietMap's own (snake case) field names. */
type Boundary = Record<string, unknown>;

const CITY_FULL_NAME = 'full_name';

const boundary = (
  type: number,
  prefix: string,
  fullName: string,
): Boundary => ({
  type,
  id: 1,
  name: fullName.slice(prefix.length + 1),
  prefix,
  [CITY_FULL_NAME]: fullName,
});

/** An Autocomplete v4 item (`display_type=2`) named after its first boundary. */
const cityItem = (name: string, boundaries?: Boundary[]) => ({
  [REF_ID]: `auto:${name}`,
  distance: 1.5,
  address: '',
  name,
  display: name,
  ...(boundaries === undefined ? {} : { boundaries }),
  categories: [],
  [ENTRY_POINTS]: [],
});

const suggestionOf = (name: string) => ({
  placeId: `auto:${name}`,
  name,
  address: '',
});

const DA_LAT_BOUNDARY = boundary(1, 'Thành phố', 'Thành phố Đà Lạt');
const LAM_DONG_BOUNDARY = boundary(0, 'Tỉnh', 'Tỉnh Lâm Đồng');
const CITY_SEARCH = {
  query: 'đà lạt',
  near: DA_NANG_CENTRE,
  type: 'city' as const,
};

/** A city search with another text than "đà lạt". */
const citySearch = (query: string) => ({ ...CITY_SEARCH, query });

/** A city or town of district level, named by its full name. */
const districtCity = (fullName: string, prefix = 'Thành phố') =>
  cityItem(fullName, [boundary(1, prefix, fullName)]);

/** A province or a centrally-run city, named by its full name. */
const province = (fullName: string, prefix = 'Tỉnh') =>
  cityItem(fullName, [boundary(0, prefix, fullName)]);

const cityProvider = (items: unknown[]) =>
  new VietmapMapProvider(
    KEY,
    answering(() => json(items)),
  );

describe('REQ-46-9 VietmapMapProvider.autocompletePlaces city request', () => {
  it('REQ-46-9: type "city" sends one GET to autocomplete/v4 with exactly apikey, text, focus, display_type=2 and layers=CITY,DIST', async () => {
    const fetchFn = answering(() => json([]));
    const provider = new VietmapMapProvider(KEY, fetchFn);

    await provider.autocompletePlaces(CITY_SEARCH);

    expect(describeCalls(fetchFn)).toEqual([
      {
        method: 'GET',
        url: 'https://maps.vietmap.vn/api/autocomplete/v4',
        parameters: [
          ['apikey', 'test-services-key'],
          ['display_type', '2'],
          ['focus', '16.0471,108.2208'],
          ['layers', 'CITY,DIST'],
          ['text', 'đà lạt'],
        ],
      },
    ]);
  });

  it('REQ-46-9: a city call is aborted after 5000 ms like every VietMap call (REQ-11-4)', async () => {
    useFakeClock();
    const fetchFn = slowFetch(null, () => json([]));
    const provider = new VietmapMapProvider(KEY, fetchFn);

    const call = track(provider.autocompletePlaces(CITY_SEARCH));
    await vi.advanceTimersByTimeAsync(4999);
    const statusAt4999 = call.status;
    await vi.advanceTimersByTimeAsync(1);

    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(statusAt4999).toBe('pending');
    expect(call.status).toBe('rejected');
    expectSafeProviderError(call.value);
  });

  it.each([
    ['HTTP 500', () => json({ error: 'Internal Server Error' }, 500)],
    ['HTTP 423 "Your request is limited"', () => text(QUOTA_TEXT, 423)],
    ['HTTP 200 with a JSON object', () => json({ data: [] })],
  ])(
    'REQ-46-9: a city call answered with %s rejects with a MapProviderError that holds no key and no provider text (REQ-11-4)',
    async (_label, answer) => {
      const provider = new VietmapMapProvider(KEY, answering(answer));

      const error = await rejectionOf(provider.autocompletePlaces(CITY_SEARCH));

      expectSafeProviderError(error);
    },
  );
});

describe('REQ-46-9 VietmapMapProvider.autocompletePlaces city filter', () => {
  it('REQ-46-9: with the text "a", of "Thành phố Đà Lạt", "Quận Ba Đình", "Huyện Côn Đảo", "Thị xã Sa Pa" and "Tỉnh Lâm Đồng" it keeps the city, the town and the province, in that order', async () => {
    const provider = cityProvider([
      cityItem('Thành phố Đà Lạt', [DA_LAT_BOUNDARY, LAM_DONG_BOUNDARY]),
      cityItem('Quận Ba Đình', [boundary(1, 'Quận', 'Quận Ba Đình')]),
      cityItem('Huyện Côn Đảo', [boundary(1, 'Huyện', 'Huyện Côn Đảo')]),
      cityItem('Thị xã Sa Pa', [boundary(1, 'Thị xã', 'Thị xã Sa Pa')]),
      cityItem('Tỉnh Lâm Đồng', [LAM_DONG_BOUNDARY]),
    ]);

    await expect(provider.autocompletePlaces(citySearch('a'))).resolves.toEqual(
      [
        suggestionOf('Thành phố Đà Lạt'),
        suggestionOf('Thị xã Sa Pa'),
        suggestionOf('Tỉnh Lâm Đồng'),
      ],
    );
  });

  it('REQ-46-9: maps ref_id, name and address of a kept item as a search without a type does', async () => {
    const provider = cityProvider([
      {
        [REF_ID]: 'auto:da-lat-city',
        name: 'Thành phố Đà Lạt',
        address: 'Tỉnh Lâm Đồng',
        display: 'Thành phố Đà Lạt, Tỉnh Lâm Đồng',
        boundaries: [DA_LAT_BOUNDARY, LAM_DONG_BOUNDARY],
      },
    ]);

    await expect(provider.autocompletePlaces(CITY_SEARCH)).resolves.toEqual([
      {
        placeId: 'auto:da-lat-city',
        name: 'Thành phố Đà Lạt',
        address: 'Tỉnh Lâm Đồng',
      },
    ]);
  });

  it.each([
    ['no boundaries', cityItem('Thành phố Đà Lạt')],
    ['boundaries []', cityItem('Thành phố Đà Lạt', [])],
    [
      'a first boundary of type 2 (a ward)',
      cityItem('Phường 1', [boundary(2, 'Phường', 'Phường 1')]),
    ],
    [
      'a first boundary of type 2 followed by a city and a province',
      cityItem('Phường 1', [
        boundary(2, 'Phường', 'Phường 1'),
        DA_LAT_BOUNDARY,
        LAM_DONG_BOUNDARY,
      ]),
    ],
    [
      'a first boundary of type 1 "Quận" followed by a province',
      cityItem('Quận Ba Đình', [
        boundary(1, 'Quận', 'Quận Ba Đình'),
        boundary(0, 'Thành phố', 'Thành phố Hà Nội'),
      ]),
    ],
    [
      'a first boundary of type 1 "Huyện"',
      cityItem('Huyện Côn Đảo', [boundary(1, 'Huyện', 'Huyện Côn Đảo')]),
    ],
    [
      'a first boundary of type 1 "Thị trấn"',
      cityItem('Thị trấn Sa Pa', [boundary(1, 'Thị trấn', 'Thị trấn Sa Pa')]),
    ],
    [
      'a first boundary of type 1 without a prefix',
      cityItem('Đà Lạt', [{ type: 1, id: 1, name: 'Đà Lạt' }]),
    ],
    [
      'a first boundary of type 3 "Thành phố"',
      cityItem('Thành phố Đà Lạt', [{ ...DA_LAT_BOUNDARY, type: 3 }]),
    ],
    [
      'a first boundary without a type',
      cityItem('Thành phố Đà Lạt', [{ prefix: 'Thành phố', name: 'Đà Lạt' }]),
    ],
    [
      'boundaries that is not a list',
      { ...cityItem('Thành phố Đà Lạt'), boundaries: DA_LAT_BOUNDARY },
    ],
  ])('REQ-46-9: drops an item with %s', async (_label, item) => {
    const provider = cityProvider([item]);

    await expect(provider.autocompletePlaces(CITY_SEARCH)).resolves.toEqual([]);
  });

  it('REQ-46-9: an item without boundaries, one with [] and a ward together are no suggestions', async () => {
    const provider = cityProvider([
      cityItem('Đà Lạt'),
      cityItem('Thành phố Đà Lạt', []),
      cityItem('Phường 1', [boundary(2, 'Phường', 'Phường 1')]),
    ]);

    await expect(provider.autocompletePlaces(CITY_SEARCH)).resolves.toEqual([]);
  });

  it.each([
    [
      'type 0 "Tỉnh"',
      cityItem('Tỉnh Lâm Đồng', [LAM_DONG_BOUNDARY]),
      'Tỉnh Lâm Đồng',
    ],
    [
      'type 0 "Thành phố" (a centrally-run city)',
      cityItem('Thành phố Đà Nẵng', [
        boundary(0, 'Thành phố', 'Thành phố Đà Nẵng'),
      ]),
      'Thành phố Đà Nẵng',
    ],
    [
      'type 0 without a prefix',
      cityItem('Lâm Đồng', [{ type: 0, id: 68, name: 'Lâm Đồng' }]),
      'Lâm Đồng',
    ],
    [
      'type 1 "Thành phố" followed by a ward',
      cityItem('Thành phố Hội An', [
        boundary(1, 'Thành phố', 'Thành phố Hội An'),
        boundary(2, 'Phường', 'Phường Minh An'),
      ]),
      'Thành phố Hội An',
    ],
    [
      'type 1 "Thị xã"',
      cityItem('Thị xã Sa Pa', [boundary(1, 'Thị xã', 'Thị xã Sa Pa')]),
      'Thị xã Sa Pa',
    ],
  ])(
    'REQ-46-9: keeps an item whose first boundary is %s',
    async (_label, item, name) => {
      const provider = cityProvider([item]);

      await expect(provider.autocompletePlaces(CITY_SEARCH)).resolves.toEqual([
        suggestionOf(name),
      ]);
    },
  );

  it('REQ-46-9: a kept boundary does not save an item whose ref_id or name is missing or ""', async () => {
    const provider = cityProvider([
      { ...cityItem('Tỉnh A', [LAM_DONG_BOUNDARY]), [REF_ID]: '' },
      { ...cityItem('Tỉnh B', [LAM_DONG_BOUNDARY]), name: '' },
      { name: 'Tỉnh C', address: '', boundaries: [LAM_DONG_BOUNDARY] },
      cityItem('Tỉnh Lâm Đồng', [LAM_DONG_BOUNDARY]),
    ]);

    // "tỉnh" is in every name here, so only ref_id and name decide.
    await expect(
      provider.autocompletePlaces(citySearch('tỉnh')),
    ).resolves.toEqual([suggestionOf('Tỉnh Lâm Đồng')]);
  });

  it('REQ-46-9: with the text "tỉnh", of 10 items, 4 "Quận" then "Tỉnh A" to "Tỉnh F", it returns the 6 provinces in order (the service keeps the first 5)', async () => {
    const provinceNames = ['A', 'B', 'C', 'D', 'E', 'F'].map(
      (letter) => `Tỉnh ${letter}`,
    );
    const provider = cityProvider([
      ...[1, 2, 3, 4].map((number) =>
        cityItem(`Quận ${number}`, [boundary(1, 'Quận', `Quận ${number}`)]),
      ),
      ...provinceNames.map((name) => province(name)),
    ]);

    await expect(
      provider.autocompletePlaces(citySearch('tỉnh')),
    ).resolves.toEqual(provinceNames.map((name) => suggestionOf(name)));
  });
});

describe('REQ-46-9 VietmapMapProvider.autocompletePlaces city name rule', () => {
  it('REQ-46-9: "đà lạt" answered with "Thành phố Đà Lạt", then Long Xuyên, Vũng Tàu, Bạc Liêu and Bắc Giang keeps only "Thành phố Đà Lạt"', async () => {
    const provider = cityProvider([
      districtCity('Thành phố Đà Lạt'),
      districtCity('Thành phố Long Xuyên'),
      districtCity('Thành phố Vũng Tàu'),
      districtCity('Thành phố Bạc Liêu'),
      districtCity('Thành phố Bắc Giang'),
    ]);

    await expect(
      provider.autocompletePlaces(citySearch('đà lạt')),
    ).resolves.toEqual([suggestionOf('Thành phố Đà Lạt')]);
  });

  it('REQ-46-9: "vung tau" answered with "Tỉnh Bà Rịa-Vũng Tàu", "Thành phố Vũng Tàu" and "Thành phố Long Xuyên" keeps the first 2, in that order', async () => {
    const provider = cityProvider([
      province('Tỉnh Bà Rịa-Vũng Tàu'),
      districtCity('Thành phố Vũng Tàu'),
      districtCity('Thành phố Long Xuyên'),
    ]);

    await expect(
      provider.autocompletePlaces(citySearch('vung tau')),
    ).resolves.toEqual([
      suggestionOf('Tỉnh Bà Rịa-Vũng Tàu'),
      suggestionOf('Thành phố Vũng Tàu'),
    ]);
  });

  it('REQ-46-9: "sài gòn" answered with "Thành phố Hồ Chí Minh", "Tỉnh Bà Rịa-Vũng Tàu" and "Tỉnh Bình Dương" keeps only the first, found by another name', async () => {
    const provider = cityProvider([
      province('Thành phố Hồ Chí Minh', 'Thành phố'),
      province('Tỉnh Bà Rịa-Vũng Tàu'),
      province('Tỉnh Bình Dương'),
    ]);

    await expect(
      provider.autocompletePlaces(citySearch('sài gòn')),
    ).resolves.toEqual([suggestionOf('Thành phố Hồ Chí Minh')]);
  });

  it.each([
    ['da lat', 'without diacritics'],
    ['ĐÀ LẠT', 'in upper case'],
    ['  đà lạt  ', 'with spaces around it'],
    ['Da Lat', 'in mixed case without diacritics'],
    ['đa lat', 'with "đ" and no tone marks'],
    ['à lạ', 'as a part of the name'],
  ])(
    'REQ-46-9: the text "%s" (%s) keeps "Thành phố Đà Lạt" as a later item and drops "Thành phố Long Xuyên"',
    async (query) => {
      const provider = cityProvider([
        province('Tỉnh Lâm Đồng'),
        districtCity('Thành phố Long Xuyên'),
        districtCity('Thành phố Đà Lạt'),
      ]);

      await expect(
        provider.autocompletePlaces(citySearch(query)),
      ).resolves.toEqual([
        suggestionOf('Tỉnh Lâm Đồng'),
        suggestionOf('Thành phố Đà Lạt'),
      ]);
    },
  );

  it('REQ-46-9: the text "đà lạt" keeps a later item named without diacritics, "Thanh pho Da Lat", and drops "Thành phố Đà Nẵng"', async () => {
    const provider = cityProvider([
      province('Tỉnh Lâm Đồng'),
      districtCity('Thanh pho Da Lat'),
      province('Thành phố Đà Nẵng', 'Thành phố'),
    ]);

    await expect(
      provider.autocompletePlaces(citySearch('đà lạt')),
    ).resolves.toEqual([
      suggestionOf('Tỉnh Lâm Đồng'),
      suggestionOf('Thanh pho Da Lat'),
    ]);
  });

  it('REQ-46-9: a first item dropped by the boundary rule is not the trusted one: of "Quận 1", "Thành phố Hồ Chí Minh" and "Tỉnh Bình Dương", "sài gòn" keeps only "Thành phố Hồ Chí Minh"', async () => {
    const provider = cityProvider([
      cityItem('Quận 1', [boundary(1, 'Quận', 'Quận 1')]),
      province('Thành phố Hồ Chí Minh', 'Thành phố'),
      province('Tỉnh Bình Dương'),
    ]);

    await expect(
      provider.autocompletePlaces(citySearch('sài gòn')),
    ).resolves.toEqual([suggestionOf('Thành phố Hồ Chí Minh')]);
  });

  it('REQ-46-9: a name that holds the text does not save a "Quận" item, first or later: "ba đình" keeps "Thành phố Hà Nội" and drops both "Quận Ba Đình" and "Tỉnh Bắc Ninh"', async () => {
    const provider = cityProvider([
      cityItem('Quận Ba Đình', [boundary(1, 'Quận', 'Quận Ba Đình')]),
      province('Thành phố Hà Nội', 'Thành phố'),
      cityItem('Quận Ba Đình', [boundary(1, 'Quận', 'Quận Ba Đình')]),
      province('Tỉnh Bắc Ninh'),
    ]);

    await expect(
      provider.autocompletePlaces(citySearch('ba đình')),
    ).resolves.toEqual([suggestionOf('Thành phố Hà Nội')]);
  });

  it('REQ-46-9: the text is looked for in the name only: a later item whose address holds "đà lạt" is dropped', async () => {
    const provider = cityProvider([
      districtCity('Thành phố Đà Lạt'),
      {
        ...province('Tỉnh Lâm Đồng'),
        address: 'Thành phố Đà Lạt',
        display: 'Tỉnh Lâm Đồng, Thành phố Đà Lạt',
      },
    ]);

    await expect(
      provider.autocompletePlaces(citySearch('đà lạt')),
    ).resolves.toEqual([suggestionOf('Thành phố Đà Lạt')]);
  });

  it('REQ-46-9: every later item that holds the text is kept, also after one that does not: "vũng tàu" keeps the items 1, 3 and 4 of 4', async () => {
    const provider = cityProvider([
      province('Tỉnh Bà Rịa-Vũng Tàu'),
      districtCity('Thành phố Long Xuyên'),
      districtCity('Thành phố Vũng Tàu'),
      districtCity('Thị xã Vũng Tàu Mới', 'Thị xã'),
    ]);

    await expect(
      provider.autocompletePlaces(citySearch('vũng tàu')),
    ).resolves.toEqual([
      suggestionOf('Tỉnh Bà Rịa-Vũng Tàu'),
      suggestionOf('Thành phố Vũng Tàu'),
      suggestionOf('Thị xã Vũng Tàu Mới'),
    ]);
  });
});

describe('REQ-11-7 VietmapMapProvider.autocompletePlaces without a type is unchanged', () => {
  it('REQ-11-7: a call without type sends display_type=1 and no layers parameter', async () => {
    const fetchFn = answering(() => json([]));
    const provider = new VietmapMapProvider(KEY, fetchFn);

    await provider.autocompletePlaces({
      query: 'đà lạt',
      near: DA_NANG_CENTRE,
    });

    expect(describeCalls(fetchFn)).toEqual([
      {
        method: 'GET',
        url: 'https://maps.vietmap.vn/api/autocomplete/v4',
        parameters: [
          ['apikey', 'test-services-key'],
          ['display_type', '1'],
          ['focus', '16.0471,108.2208'],
          ['text', 'đà lạt'],
        ],
      },
    ]);
  });

  it('REQ-11-7: a call without type keeps wards, "Quận" items and items without boundaries', async () => {
    const provider = cityProvider([
      cityItem('Phường 1', [boundary(2, 'Phường', 'Phường 1')]),
      cityItem('Quận Ba Đình', [boundary(1, 'Quận', 'Quận Ba Đình')]),
      cityItem('Chợ Đà Lạt'),
      cityItem('Cà phê Đà Lạt', []),
    ]);

    await expect(
      provider.autocompletePlaces({ query: 'đà lạt', near: DA_NANG_CENTRE }),
    ).resolves.toEqual([
      suggestionOf('Phường 1'),
      suggestionOf('Quận Ba Đình'),
      suggestionOf('Chợ Đà Lạt'),
      suggestionOf('Cà phê Đà Lạt'),
    ]);
  });
});
