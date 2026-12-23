import { afterEach, describe, expect, it } from 'vitest';
import { formatTripDayDate, toTripDates } from './trip-dates';

// OpenSpec change add-trips (PBI-46), design "Dates in the form": "Ngày đi"
// and "Ngày về" are both set or both empty. With both set the web sends
// `startDate` and `dayCount` = the days between them plus 1; with both empty
// it sends the number typed in "Số ngày". The error codes are the i18n keys
// of `trips.create.errors` (REQ-46-2 limits: 1 to 30 days).

const NO_DATES = { startDate: '', endDate: '' };
const ORIGINAL_TZ = process.env.TZ;

/** Runs `run` with the process in the time zone `timeZone`. */
const inTimeZone = <T>(timeZone: string, run: () => T): T => {
  process.env.TZ = timeZone;
  return run();
};

afterEach(() => {
  if (ORIGINAL_TZ === undefined) {
    delete process.env.TZ;
  } else {
    process.env.TZ = ORIGINAL_TZ;
  }
});

describe('REQ-46-1 toTripDates without dates: the number typed in "Số ngày"', () => {
  it('REQ-46-1: "3" with both dates empty is a trip of 3 days without a start date', () => {
    expect(toTripDates({ ...NO_DATES, dayCount: '3' })).toEqual({
      ok: true,
      startDate: null,
      dayCount: 3,
    });
  });

  it.each([
    ['1', 1],
    ['2', 2],
    ['29', 29],
    ['30', 30],
  ])('REQ-46-2: "%s" is inside 1 to 30', (dayCount, expected) => {
    expect(toTripDates({ ...NO_DATES, dayCount })).toEqual({
      ok: true,
      startDate: null,
      dayCount: expected,
    });
  });

  it.each([
    ['0'],
    ['31'],
    ['-1'],
    ['2.5'],
    [''],
    ['   '],
    ['abc'],
    ['3 ngày'],
    ['100'],
  ])(
    'REQ-46-2: "%s" is not a whole number from 1 to 30: dayCountRange',
    (dayCount) => {
      expect(toTripDates({ ...NO_DATES, dayCount })).toEqual({
        ok: false,
        error: 'dayCountRange',
      });
    },
  );
});

describe('REQ-46-1 toTripDates with both dates: startDate and the days between them plus 1', () => {
  it('REQ-46-1: 15/01/2027 to 17/01/2027 is 3 days from 2027-01-15', () => {
    expect(
      toTripDates({
        startDate: '2027-01-15',
        endDate: '2027-01-17',
        dayCount: '',
      }),
    ).toEqual({ ok: true, startDate: '2027-01-15', dayCount: 3 });
  });

  it('REQ-46-1: the same day is 1 day', () => {
    expect(
      toTripDates({
        startDate: '2027-01-15',
        endDate: '2027-01-15',
        dayCount: '',
      }),
    ).toEqual({ ok: true, startDate: '2027-01-15', dayCount: 1 });
  });

  it('REQ-46-1: the next day is 2 days', () => {
    expect(
      toTripDates({
        startDate: '2027-01-15',
        endDate: '2027-01-16',
        dayCount: '',
      }),
    ).toEqual({ ok: true, startDate: '2027-01-15', dayCount: 2 });
  });

  it.each([
    ['a month end', '2027-01-31', '2027-02-01', 2],
    ['a year end', '2026-12-31', '2027-01-01', 2],
    ['February of 2027 (28 days)', '2027-02-28', '2027-03-01', 2],
    ['February of 2028 (29 days)', '2028-02-28', '2028-03-01', 3],
    ['the last weekend of March', '2027-03-27', '2027-03-29', 3],
    ['the last weekend of October', '2027-10-30', '2027-11-01', 3],
  ])(
    'REQ-46-1: days are counted on the calendar across %s',
    (_label, startDate, endDate, dayCount) => {
      expect(toTripDates({ startDate, endDate, dayCount: '' })).toEqual({
        ok: true,
        startDate,
        dayCount,
      });
    },
  );

  it('REQ-46-1: with both dates set, the text left in "Số ngày" is not used', () => {
    expect(
      toTripDates({
        startDate: '2027-01-15',
        endDate: '2027-01-17',
        dayCount: '31',
      }),
    ).toEqual({ ok: true, startDate: '2027-01-15', dayCount: 3 });
    expect(
      toTripDates({
        startDate: '2027-01-15',
        endDate: '2027-01-17',
        dayCount: '7',
      }),
    ).toEqual({ ok: true, startDate: '2027-01-15', dayCount: 3 });
  });

  it('REQ-46-2: 01/01/2027 to 30/01/2027 is 30 days, the longest trip', () => {
    expect(
      toTripDates({
        startDate: '2027-01-01',
        endDate: '2027-01-30',
        dayCount: '',
      }),
    ).toEqual({ ok: true, startDate: '2027-01-01', dayCount: 30 });
  });

  it('REQ-46-2: 01/01/2027 to 31/01/2027 is 31 days: tooLong', () => {
    expect(
      toTripDates({
        startDate: '2027-01-01',
        endDate: '2027-01-31',
        dayCount: '',
      }),
    ).toEqual({ ok: false, error: 'tooLong' });
  });

  it('REQ-46-2: a range of a year is tooLong, whatever "Số ngày" says', () => {
    expect(
      toTripDates({
        startDate: '2027-01-01',
        endDate: '2028-01-01',
        dayCount: '3',
      }),
    ).toEqual({ ok: false, error: 'tooLong' });
  });

  it('REQ-46-2: "Ngày về" 15/01/2027 before "Ngày đi" 17/01/2027 is endBeforeStart', () => {
    expect(
      toTripDates({
        startDate: '2027-01-17',
        endDate: '2027-01-15',
        dayCount: '',
      }),
    ).toEqual({ ok: false, error: 'endBeforeStart' });
  });

  it('REQ-46-2: an end 1 day before the start is endBeforeStart, also across a year end and with a valid "Số ngày"', () => {
    expect(
      toTripDates({
        startDate: '2027-01-15',
        endDate: '2027-01-14',
        dayCount: '3',
      }),
    ).toEqual({ ok: false, error: 'endBeforeStart' });
    expect(
      toTripDates({
        startDate: '2027-01-01',
        endDate: '2026-12-31',
        dayCount: '',
      }),
    ).toEqual({ ok: false, error: 'endBeforeStart' });
  });
});

describe('REQ-46-1 toTripDates with one date only', () => {
  it('REQ-46-1: only "Ngày đi" is datesIncomplete, even with a valid "Số ngày"', () => {
    expect(
      toTripDates({ startDate: '2027-01-15', endDate: '', dayCount: '3' }),
    ).toEqual({ ok: false, error: 'datesIncomplete' });
    expect(
      toTripDates({ startDate: '2027-01-15', endDate: '', dayCount: '' }),
    ).toEqual({ ok: false, error: 'datesIncomplete' });
  });

  it('REQ-46-1: only "Ngày về" is datesIncomplete, even with a valid "Số ngày"', () => {
    expect(
      toTripDates({ startDate: '', endDate: '2027-01-17', dayCount: '3' }),
    ).toEqual({ ok: false, error: 'datesIncomplete' });
    expect(
      toTripDates({ startDate: '', endDate: '2027-01-17', dayCount: '' }),
    ).toEqual({ ok: false, error: 'datesIncomplete' });
  });
});

describe('REQ-46-1 toTripDates has no time zone', () => {
  it.each([
    ['America/Los_Angeles'],
    ['Asia/Ho_Chi_Minh'],
    ['Pacific/Kiritimati'],
  ])(
    'REQ-46-1: in %s, 15/01/2027 to 17/01/2027 is 3 days from 2027-01-15, and a March weekend is 3 days',
    (timeZone) => {
      expect(
        inTimeZone(timeZone, () => [
          toTripDates({
            startDate: '2027-01-15',
            endDate: '2027-01-17',
            dayCount: '',
          }),
          toTripDates({
            startDate: '2027-03-13',
            endDate: '2027-03-15',
            dayCount: '',
          }),
        ]),
      ).toEqual([
        { ok: true, startDate: '2027-01-15', dayCount: 3 },
        { ok: true, startDate: '2027-03-13', dayCount: 3 },
      ]);
    },
  );
});

describe('REQ-46-3 formatTripDayDate: the date of day n as dd/MM/yyyy', () => {
  it('REQ-46-3: days 1, 2 and 3 of 2027-01-15 are 15/01/2027, 16/01/2027 and 17/01/2027', () => {
    expect([
      formatTripDayDate('2027-01-15', 1),
      formatTripDayDate('2027-01-15', 2),
      formatTripDayDate('2027-01-15', 3),
    ]).toEqual(['15/01/2027', '16/01/2027', '17/01/2027']);
  });

  it('REQ-46-3: the day and the month are written with 2 digits', () => {
    expect(formatTripDayDate('2027-03-05', 1)).toBe('05/03/2027');
    expect(formatTripDayDate('2027-03-05', 5)).toBe('09/03/2027');
    expect(formatTripDayDate('2027-03-05', 6)).toBe('10/03/2027');
  });

  it.each([
    ['a month end', '2027-01-31', 2, '01/02/2027'],
    ['a year end', '2026-12-31', 2, '01/01/2027'],
    ['28 February 2027', '2027-02-28', 2, '01/03/2027'],
    ['28 February 2028 (leap year)', '2028-02-28', 2, '29/02/2028'],
    ['29 February 2028', '2028-02-28', 3, '01/03/2028'],
    ['day 30, the last of the longest trip', '2027-01-15', 30, '13/02/2027'],
  ])(
    'REQ-46-3: the calendar is followed across %s',
    (_label, startDate, dayNumber, expected) => {
      expect(formatTripDayDate(startDate, dayNumber)).toBe(expected);
    },
  );

  it.each([
    ['America/Los_Angeles'],
    ['Asia/Ho_Chi_Minh'],
    ['Pacific/Kiritimati'],
  ])(
    'REQ-46-3: in %s, day 1 of 2027-01-15 is 15/01/2027 and day 2 of 2027-03-13 is 14/03/2027',
    (timeZone) => {
      expect(
        inTimeZone(timeZone, () => [
          formatTripDayDate('2027-01-15', 1),
          formatTripDayDate('2027-03-13', 2),
          formatTripDayDate('2027-03-13', 3),
        ]),
      ).toEqual(['15/01/2027', '14/03/2027', '15/03/2027']);
    },
  );
});
