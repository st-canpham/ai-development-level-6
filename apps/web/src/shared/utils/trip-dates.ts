import { TRIP_DAY_COUNT_MAX, TRIP_DAY_COUNT_MIN } from '@travel/shared';

/** Why the dates of the create form cannot become a trip (i18n key of the message). */
export type TripDatesError =
  'dayCountRange' | 'datesIncomplete' | 'endBeforeStart' | 'tooLong';

/** The three boxes of the create form as typed: `YYYY-MM-DD` or `''`, and text. */
export interface TripDatesInput {
  /** "Ngày đi". */
  startDate: string;
  /** "Ngày về". */
  endDate: string;
  /** "Số ngày", used only while both dates are empty. */
  dayCount: string;
}

export type TripDatesResult =
  | { ok: true; startDate: string | null; dayCount: number }
  | { ok: false; error: TripDatesError };

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const WHOLE_NUMBER = /^\d+$/;

/**
 * The UTC instant of midnight of a `YYYY-MM-DD` date plus `addedDays`. UTC has
 * no clock change, so days are counted on the calendar in every time zone.
 */
const toUtcTime = (date: string, addedDays = 0): number => {
  const [year, month, day] = date.split('-').map(Number);
  return Date.UTC(year, month - 1, day + addedDays);
};

/**
 * Turns the form's dates into the `startDate` and `dayCount` of `POST /trips`.
 * Both dates set: `startDate` and the days from one to the other, both
 * included (15/01 to 17/01 is 3, the same day is 1); `endBeforeStart` when the
 * end is earlier, `tooLong` over TRIP_DAY_COUNT_MAX days. One date only:
 * `datesIncomplete`. No date: `startDate` null and the whole number typed in
 * `dayCount`, or `dayCountRange` when it is not one from TRIP_DAY_COUNT_MIN to
 * TRIP_DAY_COUNT_MAX.
 */
export const toTripDates = (input: TripDatesInput): TripDatesResult => {
  const { startDate, endDate } = input;
  if (startDate === '' && endDate === '') {
    const dayCount = WHOLE_NUMBER.test(input.dayCount)
      ? Number(input.dayCount)
      : Number.NaN;
    return dayCount >= TRIP_DAY_COUNT_MIN && dayCount <= TRIP_DAY_COUNT_MAX
      ? { ok: true, startDate: null, dayCount }
      : { ok: false, error: 'dayCountRange' };
  }
  if (startDate === '' || endDate === '') {
    return { ok: false, error: 'datesIncomplete' };
  }
  const dayCount =
    Math.round((toUtcTime(endDate) - toUtcTime(startDate)) / MS_PER_DAY) + 1;
  if (dayCount < 1) {
    return { ok: false, error: 'endBeforeStart' };
  }
  if (dayCount > TRIP_DAY_COUNT_MAX) {
    return { ok: false, error: 'tooLong' };
  }
  return { ok: true, startDate, dayCount };
};

const twoDigits = (value: number): string => String(value).padStart(2, '0');

/**
 * The calendar date of day `dayNumber` (1 is `startDate`, a `YYYY-MM-DD`
 * date) written `dd/MM/yyyy`: day 2 of `2027-01-15` is `16/01/2027`. Plain
 * calendar arithmetic, no time zone.
 */
export const formatTripDayDate = (
  startDate: string,
  dayNumber: number,
): string => {
  const date = new Date(toUtcTime(startDate, dayNumber - 1));
  return [
    twoDigits(date.getUTCDate()),
    twoDigits(date.getUTCMonth() + 1),
    String(date.getUTCFullYear()),
  ].join('/');
};
