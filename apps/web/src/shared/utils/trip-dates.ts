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
  void input;
  throw new Error('not implemented');
};

/**
 * The calendar date of day `dayNumber` (1 is `startDate`, a `YYYY-MM-DD`
 * date) written `dd/MM/yyyy`: day 2 of `2027-01-15` is `16/01/2027`. Plain
 * calendar arithmetic, no time zone.
 */
export const formatTripDayDate = (
  startDate: string,
  dayNumber: number,
): string => {
  void startDate;
  void dayNumber;
  throw new Error('not implemented');
};
