import { describe, expect, it } from 'vitest';
import {
  PLACE_AUTOCOMPLETE_TYPES,
  PLACE_ERROR_CODES,
  PLACE_ID_MAX_LENGTH,
  PLACE_QUERY_MAX_LENGTH,
  PLACE_QUERY_MIN_LENGTH,
  PLACE_SUGGESTION_LIMIT,
  PlaceAutocompleteQuerySchema,
  PlaceAutocompleteResponseSchema,
  PlaceDetailsParamsSchema,
  PlaceErrorResponseSchema,
  PlaceResponseSchema,
  PlaceSuggestionSchema,
} from './places.schema';

// OpenSpec change add-place-search (PBI-11). The values are the ones of the
// spec scenarios. Query-string values arrive as text, so `lat` and `lng` are
// given as strings here unless a test says otherwise.

const DA_NANG = { lat: '16.0471', lng: '108.2208' };

const CAU_RONG_SUGGESTION = {
  placeId: 'fake-cau-rong',
  name: 'Cầu Rồng',
  address: 'Phường Hải Châu, Thành phố Đà Nẵng',
};
const CAU_RONG = {
  ...CAU_RONG_SUGGESTION,
  location: { lat: 16.0611, lng: 108.2272 },
};

const suggestions = (count: number) =>
  Array.from({ length: count }, (_unused, index) => ({
    placeId: `fake-${index}`,
    name: `Place ${index}`,
    address: 'Phường Hải Châu, Thành phố Đà Nẵng',
  }));

describe('REQ-11-2 place limits', () => {
  it('REQ-11-2: the query is 2 to 100 characters, a place id at most 512, and 5 suggestions at most (REQ-11-1)', () => {
    expect({
      PLACE_QUERY_MIN_LENGTH,
      PLACE_QUERY_MAX_LENGTH,
      PLACE_ID_MAX_LENGTH,
      PLACE_SUGGESTION_LIMIT,
    }).toEqual({
      PLACE_QUERY_MIN_LENGTH: 2,
      PLACE_QUERY_MAX_LENGTH: 100,
      PLACE_ID_MAX_LENGTH: 512,
      PLACE_SUGGESTION_LIMIT: 5,
    });
  });
});

describe('REQ-11-2 PlaceAutocompleteQuerySchema', () => {
  it('REQ-11-2: reads q, lat and lng of a query string, the coordinates as numbers', () => {
    expect(
      PlaceAutocompleteQuerySchema.parse({
        q: 'cà phê Đà Lạt',
        lat: '11.9404',
        lng: '108.4583',
      }),
    ).toEqual({ q: 'cà phê Đà Lạt', lat: 11.9404, lng: 108.4583 });
  });

  it('REQ-11-2: trims the query ("  CẦU RỒNG  " is "CẦU RỒNG") and keeps its letter case', () => {
    expect(
      PlaceAutocompleteQuerySchema.parse({ q: '  CẦU RỒNG  ', ...DA_NANG }),
    ).toEqual({ q: 'CẦU RỒNG', lat: 16.0471, lng: 108.2208 });
  });

  it('REQ-11-2: accepts a query of two characters after trimming ("  ab  " is "ab")', () => {
    expect(
      PlaceAutocompleteQuerySchema.parse({ q: '  ab  ', ...DA_NANG }).q,
    ).toBe('ab');
  });

  it.each([
    ['one character', 'a'],
    ['one character between spaces', '  a  '],
    ['an empty text', ''],
    ['spaces only', '    '],
  ])('REQ-11-2: refuses a query of %s', (_label, q) => {
    expect(
      PlaceAutocompleteQuerySchema.safeParse({ q, ...DA_NANG }).success,
    ).toBe(false);
  });

  it('REQ-11-2: accepts a query of 100 characters and refuses 101', () => {
    const at = PlaceAutocompleteQuerySchema.safeParse({
      q: 'a'.repeat(100),
      ...DA_NANG,
    });
    const over = PlaceAutocompleteQuerySchema.safeParse({
      q: 'a'.repeat(101),
      ...DA_NANG,
    });

    expect(at.success).toBe(true);
    expect(at.data?.q).toBe('a'.repeat(100));
    expect(over.success).toBe(false);
  });

  it('REQ-11-2: counts the 100 characters after trimming (100 characters between spaces are accepted)', () => {
    expect(
      PlaceAutocompleteQuerySchema.parse({
        q: `  ${'a'.repeat(100)}  `,
        ...DA_NANG,
      }).q,
    ).toBe('a'.repeat(100));
  });

  it.each([
    ['a missing q', DA_NANG],
    ['a q that is a number', { q: 12, ...DA_NANG }],
  ])('REQ-11-2: refuses %s', (_label, query) => {
    expect(PlaceAutocompleteQuerySchema.safeParse(query).success).toBe(false);
  });

  it.each([
    ['lat 90 with lng -180', { lat: '90', lng: '-180' }, [90, -180]],
    ['lat -90 with lng 180', { lat: '-90', lng: '180' }, [-90, 180]],
    ['lat 0 with lng 0', { lat: '0', lng: '0' }, [0, 0]],
    ['numbers, not text', { lat: 16.0471, lng: 108.2208 }, [16.0471, 108.2208]],
  ])('REQ-11-2: accepts %s', (_label, coordinates, [lat, lng]) => {
    expect(
      PlaceAutocompleteQuerySchema.parse({ q: 'cầu', ...coordinates }),
    ).toEqual({ q: 'cầu', lat, lng });
  });

  it.each([
    ['lat 90.0001', { lat: '90.0001', lng: '108.2208' }],
    ['lat -90.0001', { lat: '-90.0001', lng: '108.2208' }],
    ['lng -180.0001', { lat: '16.0471', lng: '-180.0001' }],
    ['lng 180.0001', { lat: '16.0471', lng: '180.0001' }],
    ['no lat', { lng: '108.2208' }],
    ['no lng', { lat: '16.0471' }],
    ['lat "abc"', { lat: 'abc', lng: '108.2208' }],
    ['lng "abc"', { lat: '16.0471', lng: 'abc' }],
    ['the empty value lat=', { lat: '', lng: '108.2208' }],
    ['the empty value lng=', { lat: '16.0471', lng: '' }],
    ['a blank lat', { lat: '   ', lng: '108.2208' }],
    ['a blank lng', { lat: '16.0471', lng: '  ' }],
    ['lat "16.0471abc"', { lat: '16.0471abc', lng: '108.2208' }],
    ['lat Infinity', { lat: 'Infinity', lng: '108.2208' }],
  ])('REQ-11-2: refuses %s', (_label, coordinates) => {
    expect(
      PlaceAutocompleteQuerySchema.safeParse({ q: 'cầu', ...coordinates })
        .success,
    ).toBe(false);
  });

  it('REQ-11-2: names the field that is wrong (lat for lat=, q for "a")', () => {
    const blankLat = PlaceAutocompleteQuerySchema.safeParse({
      q: 'cầu',
      lat: '',
      lng: '108.2208',
    });
    const shortQuery = PlaceAutocompleteQuerySchema.safeParse({
      q: 'a',
      ...DA_NANG,
    });

    expect(blankLat.error?.issues.map((issue) => issue.path)).toEqual([
      ['lat'],
    ]);
    expect(shortQuery.error?.issues.map((issue) => issue.path)).toEqual([
      ['q'],
    ]);
  });
});

// OpenSpec change trips-city-destination (PBI-46): the optional `type` of the
// autocomplete query. The stub commit holds the whole schema, so these tests
// pass before the green step by design.
describe('REQ-46-8 PlaceAutocompleteQuerySchema type', () => {
  const DA_LAT_QUERY = { q: 'đà lạt', ...DA_NANG };

  it('REQ-46-8: the only type of place a search can be limited to is "city"', () => {
    expect([...PLACE_AUTOCOMPLETE_TYPES]).toEqual(['city']);
  });

  it('REQ-46-8: a query without type is read without a type key', () => {
    const parsed = PlaceAutocompleteQuerySchema.parse(DA_LAT_QUERY);

    expect(parsed).toEqual({ q: 'đà lạt', lat: 16.0471, lng: 108.2208 });
    expect('type' in parsed).toBe(false);
  });

  it('REQ-46-8: type=city is kept as "city"', () => {
    expect(
      PlaceAutocompleteQuerySchema.parse({ ...DA_LAT_QUERY, type: 'city' }),
    ).toEqual({ q: 'đà lạt', lat: 16.0471, lng: 108.2208, type: 'city' });
  });

  it.each([
    ['"street"', 'street'],
    ['the empty value type=', ''],
    ['"City" (another letter case)', 'City'],
    ['"city " (a space after)', 'city '],
    ['"cities"', 'cities'],
    ['a number', 1],
    ['null', null],
    ['a list ["city"] (type given twice)', ['city']],
  ])('REQ-46-8: refuses the type %s, naming the field type', (_label, type) => {
    const parsed = PlaceAutocompleteQuerySchema.safeParse({
      ...DA_LAT_QUERY,
      type,
    });

    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues.map((issue) => issue.path)).toEqual([['type']]);
  });
});

describe('REQ-11-2 PlaceDetailsParamsSchema', () => {
  it.each([
    ['a fake place id', 'fake-cau-rong'],
    ['a provider prefix with ":"', 'auto:RAkPcicm-Z3d_NQ'],
    ['one character', 'a'],
    ['every kind of allowed character', 'AZaz09_-:'],
    ['512 characters', 'a'.repeat(512)],
  ])('REQ-11-2: accepts %s', (_label, placeId) => {
    expect(PlaceDetailsParamsSchema.parse({ placeId })).toEqual({ placeId });
  });

  it.each([
    ['"abc$def"', 'abc$def'],
    ['513 characters', 'a'.repeat(513)],
    ['an empty text', ''],
    ['a space', 'fake cau rong'],
    ['a slash', 'fake/cau-rong'],
    ['a dot', 'fake.cau-rong'],
    ['a letter with a mark', 'cầu-rồng'],
    ['a line break after a valid id', 'fake-cau-rong\n'],
    ['a line break before a valid id', '\nfake-cau-rong'],
  ])('REQ-11-2: refuses a place id with %s', (_label, placeId) => {
    expect(PlaceDetailsParamsSchema.safeParse({ placeId }).success).toBe(false);
  });

  it('REQ-11-2: refuses a missing place id', () => {
    expect(PlaceDetailsParamsSchema.safeParse({}).success).toBe(false);
  });
});

describe('REQ-11-1 PlaceAutocompleteResponseSchema', () => {
  it('REQ-11-1: a suggestion has placeId, name and address, and no location', () => {
    expect(PlaceSuggestionSchema.parse(CAU_RONG)).toEqual(CAU_RONG_SUGGESTION);
  });

  it('REQ-11-1: accepts an empty address and refuses an empty placeId or name', () => {
    expect(
      PlaceSuggestionSchema.safeParse({ ...CAU_RONG_SUGGESTION, address: '' })
        .success,
    ).toBe(true);
    expect(
      PlaceSuggestionSchema.safeParse({ ...CAU_RONG_SUGGESTION, placeId: '' })
        .success,
    ).toBe(false);
    expect(
      PlaceSuggestionSchema.safeParse({ ...CAU_RONG_SUGGESTION, name: '' })
        .success,
    ).toBe(false);
  });

  it.each([
    ['no', 0],
    ['5', 5],
  ])('REQ-11-1: accepts %s suggestions', (_label, count) => {
    const body = { suggestions: suggestions(count) };

    expect(PlaceAutocompleteResponseSchema.parse(body)).toEqual(body);
  });

  it('REQ-11-1: refuses 6 suggestions', () => {
    expect(
      PlaceAutocompleteResponseSchema.safeParse({ suggestions: suggestions(6) })
        .success,
    ).toBe(false);
  });
});

describe('REQ-11-3 PlaceResponseSchema', () => {
  it('REQ-11-3: holds placeId, name, address and location of Cầu Rồng', () => {
    expect(PlaceResponseSchema.parse(CAU_RONG)).toEqual(CAU_RONG);
  });

  it.each([
    ['no location', CAU_RONG_SUGGESTION],
    [
      'a lat of 90.0001',
      { ...CAU_RONG, location: { lat: 90.0001, lng: 108.2272 } },
    ],
    [
      'a lng that is text',
      { ...CAU_RONG, location: { lat: 16.0611, lng: '108.2272' } },
    ],
    ['an empty name', { ...CAU_RONG, name: '' }],
  ])('REQ-11-3: refuses a place with %s', (_label, place) => {
    expect(PlaceResponseSchema.safeParse(place).success).toBe(false);
  });
});

describe('REQ-11-3 REQ-11-4 PlaceErrorResponseSchema', () => {
  it('REQ-11-3: the place error codes are PLACE_NOT_FOUND and MAP_PROVIDER_UNAVAILABLE (REQ-11-4)', () => {
    expect([...PLACE_ERROR_CODES]).toEqual([
      'PLACE_NOT_FOUND',
      'MAP_PROVIDER_UNAVAILABLE',
    ]);
  });

  it.each([
    { statusCode: 404, code: 'PLACE_NOT_FOUND', message: 'Place not found' },
    {
      statusCode: 502,
      code: 'MAP_PROVIDER_UNAVAILABLE',
      message: 'Map provider unavailable',
    },
  ])('REQ-11-4: accepts the error body %o', (body) => {
    expect(PlaceErrorResponseSchema.parse(body)).toEqual(body);
  });

  it.each([
    { statusCode: 404, code: 'AUTH_REQUIRED', message: 'Place not found' },
    { statusCode: 404, code: 'PLACE_NOT_FOUND', message: '' },
    { statusCode: 404, code: 'PLACE_NOT_FOUND' },
    { statusCode: 404.5, code: 'PLACE_NOT_FOUND', message: 'Place not found' },
    { code: 'PLACE_NOT_FOUND', message: 'Place not found' },
  ])('REQ-11-4: refuses the error body %o', (body) => {
    expect(PlaceErrorResponseSchema.safeParse(body).success).toBe(false);
  });
});
