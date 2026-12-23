import { z } from 'zod';
import { LatLngSchema } from './geo.schema';
import { PlaceDetailsParamsSchema } from './places.schema';

/** Longest trip name, counted after trimming. */
export const TRIP_NAME_MAX_LENGTH = 100;
/** Fewest and most days of one trip. */
export const TRIP_DAY_COUNT_MIN = 1;
export const TRIP_DAY_COUNT_MAX = 30;
/** First and last start date a request may set, written `YYYY-MM-DD`. */
export const TRIP_START_DATE_MIN = '2000-01-01';
export const TRIP_START_DATE_MAX = '2100-12-31';

const tripName = z.string().trim().min(1).max(TRIP_NAME_MAX_LENGTH);
/** A whole number of days; text such as `"3"` is refused, not converted. */
const tripDayCount = z
  .number()
  .int()
  .min(TRIP_DAY_COUNT_MIN)
  .max(TRIP_DAY_COUNT_MAX);
/** A real calendar date written `YYYY-MM-DD` (`2027-02-30` is refused), or null. */
const tripStartDate = z.iso.date().nullable();
/**
 * The start date of a request: also from `TRIP_START_DATE_MIN` to
 * `TRIP_START_DATE_MAX` (dates written `YYYY-MM-DD` sort as text). Responses
 * keep `tripStartDate`, so a date that is already stored never fails one.
 */
const tripRequestStartDate = z.iso
  .date()
  .refine(
    (date) => date >= TRIP_START_DATE_MIN && date <= TRIP_START_DATE_MAX,
    {
      message: `Must be from ${TRIP_START_DATE_MIN} to ${TRIP_START_DATE_MAX}`,
    },
  )
  .nullable();

/**
 * Where the trip goes: what the map provider returns for the stored place
 * reference. It is read for each response and never stored.
 */
export const TripDestinationSchema = z.object({
  name: z.string().min(1),
  address: z.string(),
  location: LatLngSchema,
});
export type TripDestination = z.infer<typeof TripDestinationSchema>;

/**
 * A trip in every response (OpenSpec change add-trips). `name` is null until
 * the person names the trip; `destination` is null when the map provider
 * cannot return it.
 */
export const TripSchema = z.object({
  id: z.uuid(),
  name: tripName.nullable(),
  destination: TripDestinationSchema.nullable(),
  dayCount: tripDayCount,
  startDate: tripStartDate,
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type Trip = z.infer<typeof TripSchema>;

/**
 * Body of `POST /trips`. `destinationPlaceId` is the `placeId` of a place
 * suggestion; the api looks the place up, so no name or location is sent.
 * Without a `name` the trip has none (`name: null` in the response).
 */
export const CreateTripRequestSchema = z.object({
  destinationPlaceId: PlaceDetailsParamsSchema.shape.placeId,
  dayCount: tripDayCount,
  name: tripName.optional(),
  startDate: tripRequestStartDate.optional(),
});
export type CreateTripRequest = z.infer<typeof CreateTripRequestSchema>;

/**
 * Body of `PATCH /trips/:tripId`: any of the three fields, at least one.
 * `startDate: null` clears the start date.
 */
export const UpdateTripRequestSchema = z
  .object({
    name: tripName.optional(),
    dayCount: tripDayCount.optional(),
    startDate: tripRequestStartDate.optional(),
  })
  .refine(
    (body) =>
      body.name !== undefined ||
      body.dayCount !== undefined ||
      body.startDate !== undefined,
    { message: 'At least one of name, dayCount or startDate is required' },
  );
export type UpdateTripRequest = z.infer<typeof UpdateTripRequestSchema>;

/** Response of `GET /trips`: the caller's trips, the newest first. */
export const TripListResponseSchema = z.object({
  trips: z.array(TripSchema),
});
export type TripListResponse = z.infer<typeof TripListResponseSchema>;

/** Path parameter of `/trips/:tripId`. */
export const TripIdParamSchema = z.object({
  tripId: z.uuid(),
});
export type TripIdParam = z.infer<typeof TripIdParamSchema>;
