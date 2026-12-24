import { HttpException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import {
  MapProviderError,
  type MapProvider,
  type Place,
  type PlaceSuggestion,
} from '../../providers/map/map-provider.interface';
import { PlacesService } from './places.service';

// OpenSpec change add-place-search (PBI-11): the use cases behind
// `GET /places/autocomplete` and `GET /places/:placeId`, against a stubbed
// map port.

const DA_NANG_QUERY = { q: 'Đà Nẵng', lat: 16.0471, lng: 108.2208 };
const CAU_RONG: Place = {
  placeId: 'fake-cau-rong',
  name: 'Cầu Rồng',
  address: 'Phường Hải Châu, Thành phố Đà Nẵng',
  location: { lat: 16.0611, lng: 108.2272 },
};
const NOT_FOUND = {
  statusCode: 404,
  code: 'PLACE_NOT_FOUND',
  message: 'Place not found',
};
const UNAVAILABLE = {
  statusCode: 502,
  code: 'MAP_PROVIDER_UNAVAILABLE',
  message: 'Map provider unavailable',
};

const suggestions = (count: number): PlaceSuggestion[] =>
  Array.from({ length: count }, (_unused, index) => ({
    placeId: `auto:item-${index}`,
    name: `Bảo tàng ${index} Đà Nẵng`,
    address: `Phường ${index}, Thành phố Đà Nẵng`,
  }));

const notUsed = (): Promise<never> =>
  Promise.reject(new Error('not used by the places service'));

const createService = (
  overrides: Partial<Pick<MapProvider, 'autocompletePlaces' | 'getPlace'>> = {},
) => {
  const map = {
    autocompletePlaces: vi.fn<MapProvider['autocompletePlaces']>(
      overrides.autocompletePlaces ?? (() => Promise.resolve([])),
    ),
    getPlace: vi.fn<MapProvider['getPlace']>(
      overrides.getPlace ?? (() => Promise.resolve(null)),
    ),
    distanceMatrix: vi.fn<MapProvider['distanceMatrix']>(notUsed),
    getRoute: vi.fn<MapProvider['getRoute']>(notUsed),
  };
  return { map, service: new PlacesService(map) };
};

/** The rejection of a use case, whether it throws or rejects. */
const failureOf = async (run: () => Promise<unknown>): Promise<unknown> => {
  try {
    await run();
  } catch (error) {
    return error;
  }
  throw new Error('expected the call to fail');
};

const expectHttpError = (
  error: unknown,
  body: { statusCode: number; code: string; message: string },
): void => {
  expect(error).toBeInstanceOf(HttpException);
  const exception = error as HttpException;
  expect(exception.getStatus()).toBe(body.statusCode);
  expect(exception.getResponse()).toEqual(body);
};

describe('REQ-11-1 PlacesService.autocomplete', () => {
  it('REQ-11-1: asks the map provider once, with q as the query and lat, lng as the point', async () => {
    const { map, service } = createService();

    await service.autocomplete({
      q: 'cà phê Đà Lạt',
      lat: 11.9404,
      lng: 108.4583,
    });

    expect(map.autocompletePlaces.mock.calls).toEqual([
      [{ query: 'cà phê Đà Lạt', near: { lat: 11.9404, lng: 108.4583 } }],
    ]);
    expect(map.getPlace).toHaveBeenCalledTimes(0);
  });

  it.each([
    [0, 0],
    [1, 1],
    [4, 4],
    [5, 5],
    [6, 5],
    [7, 5],
    [10, 5],
  ])(
    'REQ-11-1: %i suggestions of the provider are answered as its first %i, in its order',
    async (given, answered) => {
      const all = suggestions(given);
      const { service } = createService({
        autocompletePlaces: vi.fn<MapProvider['autocompletePlaces']>(() =>
          Promise.resolve(all),
        ),
      });

      await expect(service.autocomplete(DA_NANG_QUERY)).resolves.toEqual({
        suggestions: suggestions(given).slice(0, answered),
      });
    },
  );

  it('REQ-11-1: no match is `suggestions` []', async () => {
    const { service } = createService();

    await expect(
      service.autocomplete({ q: 'zzqx', lat: 16.0471, lng: 108.2208 }),
    ).resolves.toEqual({ suggestions: [] });
  });
});

// OpenSpec change trips-city-destination (PBI-46): `type=city` goes to the map
// port as it came; a search without it reaches the port exactly as before.
describe('REQ-46-8 PlacesService.autocomplete with a type', () => {
  const DA_LAT_CITY = {
    placeId: 'fake-thanh-pho-da-lat',
    name: 'Thành phố Đà Lạt',
    address: 'Thành phố Đà Lạt, Tỉnh Lâm Đồng',
  };

  it('REQ-46-8: type "city" asks the map provider once with type "city" and answers its suggestions', async () => {
    const { map, service } = createService({
      autocompletePlaces: vi.fn<MapProvider['autocompletePlaces']>(() =>
        Promise.resolve([DA_LAT_CITY]),
      ),
    });

    await expect(
      service.autocomplete({
        q: 'đà lạt',
        lat: 16.0471,
        lng: 108.2208,
        type: 'city',
      }),
    ).resolves.toEqual({ suggestions: [DA_LAT_CITY] });
    expect(map.autocompletePlaces.mock.calls).toEqual([
      [
        {
          query: 'đà lạt',
          near: { lat: 16.0471, lng: 108.2208 },
          type: 'city',
        },
      ],
    ]);
    expect(map.getPlace).toHaveBeenCalledTimes(0);
  });

  it('REQ-46-8: without a type the input of the map provider has no type key (REQ-11-7 unchanged)', async () => {
    const { map, service } = createService();

    await service.autocomplete({ q: 'đà lạt', lat: 16.0471, lng: 108.2208 });

    const [input] = map.autocompletePlaces.mock.calls[0] ?? [];
    expect(input).toEqual({
      query: 'đà lạt',
      near: { lat: 16.0471, lng: 108.2208 },
    });
    expect(Object.keys(input ?? {}).sort()).toEqual(['near', 'query']);
  });

  it.each([
    [5, 5],
    [6, 5],
    [10, 5],
  ])(
    'REQ-46-8: %i cities of the provider are answered as its first %i, in its order',
    async (given, answered) => {
      const { service } = createService({
        autocompletePlaces: vi.fn<MapProvider['autocompletePlaces']>(() =>
          Promise.resolve(suggestions(given)),
        ),
      });

      await expect(
        service.autocomplete({ ...DA_NANG_QUERY, type: 'city' }),
      ).resolves.toEqual({
        suggestions: suggestions(given).slice(0, answered),
      });
    },
  );

  it('REQ-46-8: a MapProviderError of a city search is 502 MAP_PROVIDER_UNAVAILABLE (REQ-11-4)', async () => {
    const { service } = createService({
      autocompletePlaces: vi.fn<MapProvider['autocompletePlaces']>(() =>
        Promise.reject(new MapProviderError()),
      ),
    });

    const error = await failureOf(() =>
      service.autocomplete({ ...DA_NANG_QUERY, type: 'city' }),
    );

    expectHttpError(error, UNAVAILABLE);
  });
});

describe('REQ-11-3 PlacesService.getPlace', () => {
  it('REQ-11-3: answers the place of the provider, with its location', async () => {
    const { map, service } = createService({
      getPlace: vi.fn<MapProvider['getPlace']>(() => Promise.resolve(CAU_RONG)),
    });

    await expect(service.getPlace('fake-cau-rong')).resolves.toEqual({
      placeId: 'fake-cau-rong',
      name: 'Cầu Rồng',
      address: 'Phường Hải Châu, Thành phố Đà Nẵng',
      location: { lat: 16.0611, lng: 108.2272 },
    });
    expect(map.getPlace.mock.calls).toEqual([['fake-cau-rong']]);
    expect(map.autocompletePlaces).toHaveBeenCalledTimes(0);
  });

  it('REQ-11-3: a place the provider does not know (null) is 404 PLACE_NOT_FOUND "Place not found"', async () => {
    const { map, service } = createService();

    const error = await failureOf(() => service.getPlace('fake-unknown-place'));

    expectHttpError(error, NOT_FOUND);
    expect(map.getPlace.mock.calls).toEqual([['fake-unknown-place']]);
  });
});

describe('REQ-11-4 PlacesService when the map provider fails', () => {
  // What a careless adapter could put in its error: none of it may come out.
  const leaky = () =>
    new MapProviderError(
      'GET https://maps.vietmap.vn/api/autocomplete/v4?apikey=test-services-key answered 423: Your request is limited',
    );

  it('REQ-11-4: a MapProviderError of autocomplete is 502 MAP_PROVIDER_UNAVAILABLE "Map provider unavailable"', async () => {
    const { service } = createService({
      autocompletePlaces: vi.fn<MapProvider['autocompletePlaces']>(() =>
        Promise.reject(new MapProviderError()),
      ),
    });

    const error = await failureOf(() => service.autocomplete(DA_NANG_QUERY));

    expectHttpError(error, UNAVAILABLE);
  });

  it('REQ-11-4: a MapProviderError of a place call is 502 MAP_PROVIDER_UNAVAILABLE, not 404', async () => {
    const { service } = createService({
      getPlace: vi.fn<MapProvider['getPlace']>(() =>
        Promise.reject(new MapProviderError()),
      ),
    });

    const error = await failureOf(() => service.getPlace('fake-cau-rong'));

    expectHttpError(error, UNAVAILABLE);
  });

  it('REQ-11-4: the 502 body holds no API key and no provider text, whatever the provider error says', async () => {
    const { service } = createService({
      autocompletePlaces: vi.fn<MapProvider['autocompletePlaces']>(() =>
        Promise.reject(leaky()),
      ),
      getPlace: vi.fn<MapProvider['getPlace']>(() => Promise.reject(leaky())),
    });

    const fromAutocomplete = await failureOf(() =>
      service.autocomplete(DA_NANG_QUERY),
    );
    const fromPlace = await failureOf(() => service.getPlace('fake-cau-rong'));

    for (const error of [fromAutocomplete, fromPlace]) {
      expectHttpError(error, UNAVAILABLE);
      const shown = JSON.stringify((error as HttpException).getResponse());
      expect(shown).not.toContain('test-services-key');
      expect(shown).not.toContain('Your request is limited');
      expect((error as HttpException).message).not.toContain(
        'test-services-key',
      );
    }
  });
});
