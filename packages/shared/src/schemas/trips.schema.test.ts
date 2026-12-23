import { describe, expect, it } from 'vitest';
import {
  CreateTripRequestSchema,
  TRIP_DAY_COUNT_MAX,
  TRIP_DAY_COUNT_MIN,
  TRIP_NAME_MAX_LENGTH,
  TripIdParamSchema,
  TripListResponseSchema,
  TripSchema,
  UpdateTripRequestSchema,
} from './trips.schema';

// OpenSpec change add-trips (PBI-46). The values are the ones of the spec
// scenarios. The schemas were complete in the stub commit (they are
// declarations), so these tests pin the rules instead of driving them.

const CAU_RONG_DESTINATION = {
  name: 'Cầu Rồng',
  address: 'Phường Hải Châu, Thành phố Đà Nẵng',
  location: { lat: 16.0611, lng: 108.2272 },
};
const TRIP = {
  id: '3f2b8c1e-5d4a-4e6f-9a7b-1c2d3e4f5a6b',
  name: 'Cầu Rồng',
  destination: CAU_RONG_DESTINATION,
  dayCount: 3,
  startDate: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};
const CREATE = { destinationPlaceId: 'fake-cau-rong', dayCount: 2 };

const accepts = (
  schema: { safeParse: (value: unknown) => { success: boolean } },
  value: unknown,
): boolean => schema.safeParse(value).success;

describe('REQ-46-2 trip limits', () => {
  it('REQ-46-2: a name is at most 100 characters and a trip has 1 to 30 days', () => {
    expect({
      TRIP_NAME_MAX_LENGTH,
      TRIP_DAY_COUNT_MIN,
      TRIP_DAY_COUNT_MAX,
    }).toEqual({
      TRIP_NAME_MAX_LENGTH: 100,
      TRIP_DAY_COUNT_MIN: 1,
      TRIP_DAY_COUNT_MAX: 30,
    });
  });
});

describe('REQ-46-1 CreateTripRequestSchema accepted bodies', () => {
  it('REQ-46-1: { destinationPlaceId: "fake-cau-rong", dayCount: 3 } is kept as sent, without a name or a start date', () => {
    expect(
      CreateTripRequestSchema.parse({
        destinationPlaceId: 'fake-cau-rong',
        dayCount: 3,
      }),
    ).toEqual({ destinationPlaceId: 'fake-cau-rong', dayCount: 3 });
  });

  it('REQ-46-1: the name "  Đà Lạt mùa xuân  " is trimmed and the start date 2027-01-15 kept', () => {
    expect(
      CreateTripRequestSchema.parse({
        destinationPlaceId: 'fake-ho-xuan-huong',
        name: '  Đà Lạt mùa xuân  ',
        dayCount: 2,
        startDate: '2027-01-15',
      }),
    ).toEqual({
      destinationPlaceId: 'fake-ho-xuan-huong',
      name: 'Đà Lạt mùa xuân',
      dayCount: 2,
      startDate: '2027-01-15',
    });
  });

  it('REQ-46-1: a destination sent by the client (name, address, location) is dropped', () => {
    expect(
      CreateTripRequestSchema.parse({
        ...CREATE,
        destination: CAU_RONG_DESTINATION,
        ownerId: '3f2b8c1e-5d4a-4e6f-9a7b-1c2d3e4f5a6b',
      }),
    ).toEqual(CREATE);
  });

  it('REQ-46-1: a VietMap reference such as auto:RAkPcicm-Z3d_NQ is a destinationPlaceId', () => {
    expect(
      CreateTripRequestSchema.parse({
        destinationPlaceId: 'auto:RAkPcicm-Z3d_NQ',
        dayCount: 1,
      }),
    ).toEqual({ destinationPlaceId: 'auto:RAkPcicm-Z3d_NQ', dayCount: 1 });
  });
});

describe('REQ-46-2 CreateTripRequestSchema field validation', () => {
  it.each([
    ['0', 0],
    ['31', 31],
    ['2.5', 2.5],
    ['-1', -1],
    ['the text "3 ngày"', '3 ngày'],
    ['the text "3" (not converted)', '3'],
    ['null', null],
    ['NaN', Number.NaN],
  ])('REQ-46-2: dayCount %s is refused', (_label, dayCount) => {
    expect(accepts(CreateTripRequestSchema, { ...CREATE, dayCount })).toBe(
      false,
    );
  });

  it.each([1, 2, 29, 30])('REQ-46-2: dayCount %d is accepted', (dayCount) => {
    expect(CreateTripRequestSchema.parse({ ...CREATE, dayCount })).toEqual({
      ...CREATE,
      dayCount,
    });
  });

  it.each([
    ['"   " (only spaces)', '   '],
    ['an empty text', ''],
    ['101 characters "a"', 'a'.repeat(101)],
    ['a number', 5],
    ['null', null],
  ])('REQ-46-2: the name %s is refused', (_label, name) => {
    expect(accepts(CreateTripRequestSchema, { ...CREATE, name })).toBe(false);
  });

  it('REQ-46-2: a name of 1 character and a name of 100 characters "a" are accepted', () => {
    expect(CreateTripRequestSchema.parse({ ...CREATE, name: 'a' }).name).toBe(
      'a',
    );
    expect(
      CreateTripRequestSchema.parse({ ...CREATE, name: 'a'.repeat(100) }).name,
    ).toBe('a'.repeat(100));
  });

  it('REQ-46-2: the length is counted after trimming: 100 characters between spaces are accepted, 101 are not', () => {
    expect(
      CreateTripRequestSchema.parse({
        ...CREATE,
        name: `  ${'a'.repeat(100)}  `,
      }).name,
    ).toBe('a'.repeat(100));
    expect(
      accepts(CreateTripRequestSchema, {
        ...CREATE,
        name: `  ${'a'.repeat(101)}  `,
      }),
    ).toBe(false);
  });

  it.each([
    ['2027-02-30 (no such day)', '2027-02-30'],
    ['2027-02-29 (2027 is not a leap year)', '2027-02-29'],
    ['15/01/2027', '15/01/2027'],
    ['2027-1-5', '2027-1-5'],
    ['2027-13-01', '2027-13-01'],
    ['a date with a time', '2027-01-15T00:00:00.000Z'],
    ['an empty text', ''],
    ['a number', 20270115],
  ])('REQ-46-2: the startDate %s is refused', (_label, startDate) => {
    expect(accepts(CreateTripRequestSchema, { ...CREATE, startDate })).toBe(
      false,
    );
  });

  it.each([
    ['2028-02-29 (leap day)', '2028-02-29'],
    ['2027-01-15', '2027-01-15'],
    ['null', null],
  ])('REQ-46-2: the startDate %s is accepted', (_label, startDate) => {
    expect(CreateTripRequestSchema.parse({ ...CREATE, startDate })).toEqual({
      ...CREATE,
      startDate,
    });
  });

  // Review correction: a start date is from 2000-01-01 to 2100-12-31.
  it.each([
    ['1999-12-31 (the day before the first one)', '1999-12-31'],
    ['2101-01-01 (the day after the last one)', '2101-01-01'],
    ['0000-01-01 (PostgreSQL has no year 0)', '0000-01-01'],
    ['0001-01-01', '0001-01-01'],
    ['1900-01-01', '1900-01-01'],
    ['9999-12-31', '9999-12-31'],
  ])(
    'REQ-46-2: the startDate %s, outside 2000-01-01 to 2100-12-31, is refused',
    (_label, startDate) => {
      expect(accepts(CreateTripRequestSchema, { ...CREATE, startDate })).toBe(
        false,
      );
    },
  );

  it.each([
    ['2000-01-01 (the first day)', '2000-01-01'],
    ['2000-02-29 (leap day of 2000)', '2000-02-29'],
    ['2100-12-31 (the last day)', '2100-12-31'],
  ])(
    'REQ-46-2: the startDate %s, inside 2000-01-01 to 2100-12-31, is accepted',
    (_label, startDate) => {
      expect(CreateTripRequestSchema.parse({ ...CREATE, startDate })).toEqual({
        ...CREATE,
        startDate,
      });
    },
  );

  it('REQ-46-2: 2100-02-29 is refused: 2100 is not a leap year', () => {
    expect(
      accepts(CreateTripRequestSchema, { ...CREATE, startDate: '2100-02-29' }),
    ).toBe(false);
  });

  it.each([
    ['an empty text', ''],
    ['"cầu rồng" (a space and accents)', 'cầu rồng'],
    ['a space', 'fake cau-rong'],
    ['an accent', 'fake-cầu'],
    ['a dot', 'fake.cau-rong'],
    ['513 characters "a"', 'a'.repeat(513)],
    ['a number', 42],
    ['null', null],
  ])(
    'REQ-46-2: the destinationPlaceId %s is refused',
    (_label, destinationPlaceId) => {
      expect(
        accepts(CreateTripRequestSchema, { ...CREATE, destinationPlaceId }),
      ).toBe(false);
    },
  );

  it('REQ-46-2: a destinationPlaceId of 1 character and one of 512 characters "a" are accepted', () => {
    expect(
      CreateTripRequestSchema.parse({ ...CREATE, destinationPlaceId: 'a' })
        .destinationPlaceId,
    ).toBe('a');
    expect(
      CreateTripRequestSchema.parse({
        ...CREATE,
        destinationPlaceId: 'a'.repeat(512),
      }).destinationPlaceId,
    ).toBe('a'.repeat(512));
  });

  it.each([
    ['no dayCount', { destinationPlaceId: 'fake-cau-rong' }],
    ['no destinationPlaceId', { dayCount: 2 }],
    ['no field', {}],
  ])('REQ-46-2: a body with %s is refused', (_label, body) => {
    expect(accepts(CreateTripRequestSchema, body)).toBe(false);
  });
});

describe('REQ-46-4 UpdateTripRequestSchema accepted bodies', () => {
  it.each([
    ['only a name', { name: 'Huế mùa xuân' }],
    ['only a dayCount', { dayCount: 5 }],
    ['only a startDate', { startDate: '2027-01-15' }],
    ['startDate null, which clears the date', { startDate: null }],
    [
      'the three fields',
      { name: 'Huế', dayCount: 30, startDate: '2028-02-29' },
    ],
  ])('REQ-46-4: %s is kept as sent', (_label, body) => {
    expect(UpdateTripRequestSchema.parse(body)).toEqual(body);
  });

  it('REQ-46-4: the name is trimmed, and a destination in the body is dropped', () => {
    expect(
      UpdateTripRequestSchema.parse({
        name: '  Huế mùa xuân  ',
        destinationPlaceId: 'fake-ho-xuan-huong',
        destination: CAU_RONG_DESTINATION,
      }),
    ).toEqual({ name: 'Huế mùa xuân' });
  });
});

describe('REQ-46-2 UpdateTripRequestSchema field validation', () => {
  it('REQ-46-2: {} is refused: at least one of name, dayCount or startDate', () => {
    const result = UpdateTripRequestSchema.safeParse({});

    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.message)).toEqual([
      'At least one of name, dayCount or startDate is required',
    ]);
  });

  it('REQ-46-2: a body with only a field that is not of a trip is refused', () => {
    expect(
      accepts(UpdateTripRequestSchema, {
        destinationPlaceId: 'fake-cau-rong',
      }),
    ).toBe(false);
  });

  it('REQ-46-2: { name: "Lào Cai", dayCount: 31 } is refused as a whole', () => {
    expect(
      accepts(UpdateTripRequestSchema, { name: 'Lào Cai', dayCount: 31 }),
    ).toBe(false);
  });

  it.each([
    ['dayCount 0', { dayCount: 0 }],
    ['dayCount 31', { dayCount: 31 }],
    ['dayCount 2.5', { dayCount: 2.5 }],
    ['dayCount "3 ngày"', { dayCount: '3 ngày' }],
    ['dayCount null', { dayCount: null }],
    ['a name of only spaces', { name: '   ' }],
    ['a name of 101 characters', { name: 'a'.repeat(101) }],
    ['name null', { name: null }],
    ['startDate 2027-02-30', { startDate: '2027-02-30' }],
    ['startDate 15/01/2027', { startDate: '15/01/2027' }],
    ['startDate 2027-1-5', { startDate: '2027-1-5' }],
  ])('REQ-46-2: %s is refused', (_label, body) => {
    expect(accepts(UpdateTripRequestSchema, body)).toBe(false);
  });

  it.each([
    ['dayCount 1', { dayCount: 1 }],
    ['dayCount 30', { dayCount: 30 }],
    ['a name of 100 characters', { name: 'a'.repeat(100) }],
    ['startDate 2028-02-29', { startDate: '2028-02-29' }],
  ])('REQ-46-2: %s is accepted', (_label, body) => {
    expect(UpdateTripRequestSchema.parse(body)).toEqual(body);
  });

  // Review correction: a start date is from 2000-01-01 to 2100-12-31.
  it.each([
    ['1999-12-31', { startDate: '1999-12-31' }],
    ['2101-01-01', { startDate: '2101-01-01' }],
    ['0000-01-01', { startDate: '0000-01-01' }],
    ['0001-01-01', { startDate: '0001-01-01' }],
    [
      '1999-12-31 with a valid name and dayCount',
      { name: 'Huế', dayCount: 3, startDate: '1999-12-31' },
    ],
  ])(
    'REQ-46-2: the startDate %s, outside 2000-01-01 to 2100-12-31, is refused',
    (_label, body) => {
      expect(accepts(UpdateTripRequestSchema, body)).toBe(false);
    },
  );

  it.each([
    ['2000-01-01', { startDate: '2000-01-01' }],
    ['2100-12-31', { startDate: '2100-12-31' }],
  ])(
    'REQ-46-2: the startDate %s, inside 2000-01-01 to 2100-12-31, is accepted',
    (_label, body) => {
      expect(UpdateTripRequestSchema.parse(body)).toEqual(body);
    },
  );
});

describe('REQ-46-1 REQ-46-3 trip responses', () => {
  it('REQ-46-1: a trip is { id, name, destination, dayCount, startDate, createdAt, updatedAt }', () => {
    expect(TripSchema.parse(TRIP)).toEqual(TRIP);
    expect(
      TripSchema.parse({ ...TRIP, startDate: '2027-01-15' }).startDate,
    ).toBe('2027-01-15');
  });

  it('REQ-46-1: a trip the person has not named has name null', () => {
    expect(TripSchema.parse({ ...TRIP, name: null })).toEqual({
      ...TRIP,
      name: null,
    });
  });

  it('REQ-46-3: a trip whose destination the map provider cannot return has destination null', () => {
    expect(TripSchema.parse({ ...TRIP, destination: null })).toEqual({
      ...TRIP,
      destination: null,
    });
    expect(
      TripSchema.parse({ ...TRIP, name: null, destination: null }),
    ).toEqual({ ...TRIP, name: null, destination: null });
  });

  it('REQ-46-3: the list keeps a trip with name null and destination null', () => {
    const unnamed = { ...TRIP, name: null, destination: null };

    expect(TripListResponseSchema.parse({ trips: [unnamed, TRIP] })).toEqual({
      trips: [unnamed, TRIP],
    });
  });

  it.each([
    ['no name', { name: undefined }],
    ['no destination', { destination: undefined }],
    ['an empty name', { name: '' }],
    ['a name of only spaces', { name: '   ' }],
    ['a name of 101 characters "a"', { name: 'a'.repeat(101) }],
    ['a destination that is {}', { destination: {} }],
    [
      'a destination that is a place reference',
      { destination: 'fake-cau-rong' },
    ],
  ])(
    'REQ-46-1: a trip with %s is refused: name and destination are a value or null, never absent',
    (_label, change) => {
      expect(accepts(TripSchema, { ...TRIP, ...change })).toBe(false);
    },
  );

  it('REQ-46-1: a name of 100 characters "a" is a trip name in a response', () => {
    expect(TripSchema.parse({ ...TRIP, name: 'a'.repeat(100) }).name).toBe(
      'a'.repeat(100),
    );
  });

  it('REQ-46-1: fields that are not of a trip (ownerId, destination ref id) are dropped', () => {
    expect(
      TripSchema.parse({
        ...TRIP,
        ownerId: '00000000-0000-4000-8000-0000000000a1',
        destinationRefId: 'fake-cau-rong',
        destination: { ...CAU_RONG_DESTINATION, placeId: 'fake-cau-rong' },
      }),
    ).toEqual(TRIP);
  });

  it.each([
    ['an id that is not a UUID', { id: 'T1' }],
    ['dayCount 31', { dayCount: 31 }],
    ['startDate 2027-02-30', { startDate: '2027-02-30' }],
    ['no startDate', { startDate: undefined }],
    ['createdAt that is only a date', { createdAt: '2026-01-01' }],
    ['updatedAt that is not a date', { updatedAt: 'yesterday' }],
    ['a destination without a location', { destination: { name: 'Cầu Rồng' } }],
    [
      'a destination with lat 90.0001',
      {
        destination: {
          ...CAU_RONG_DESTINATION,
          location: { lat: 90.0001, lng: 108.2272 },
        },
      },
    ],
    [
      'a destination with an empty name',
      { destination: { ...CAU_RONG_DESTINATION, name: '' } },
    ],
  ])('REQ-46-1: a trip with %s is refused', (_label, change) => {
    expect(accepts(TripSchema, { ...TRIP, ...change })).toBe(false);
  });

  it('REQ-46-3: the list is { trips }, empty or in the order given', () => {
    const second = {
      ...TRIP,
      id: '00000000-0000-4000-8000-000000000002',
      name: 'Huế',
    };

    expect(TripListResponseSchema.parse({ trips: [] })).toEqual({ trips: [] });
    expect(TripListResponseSchema.parse({ trips: [TRIP, second] })).toEqual({
      trips: [TRIP, second],
    });
    expect(accepts(TripListResponseSchema, {})).toBe(false);
    expect(accepts(TripListResponseSchema, { trips: [{ name: 'Huế' }] })).toBe(
      false,
    );
  });

  it('REQ-46-3: tripId 3f2b8c1e-5d4a-4e6f-9a7b-1c2d3e4f5a6b is a trip id, "abc" and "" are not', () => {
    expect(
      TripIdParamSchema.parse({
        tripId: '3f2b8c1e-5d4a-4e6f-9a7b-1c2d3e4f5a6b',
      }),
    ).toEqual({ tripId: '3f2b8c1e-5d4a-4e6f-9a7b-1c2d3e4f5a6b' });
    expect(accepts(TripIdParamSchema, { tripId: 'abc' })).toBe(false);
    expect(accepts(TripIdParamSchema, { tripId: '' })).toBe(false);
    expect(accepts(TripIdParamSchema, {})).toBe(false);
  });
});
