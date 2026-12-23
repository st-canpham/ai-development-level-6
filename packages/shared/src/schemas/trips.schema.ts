import { z } from 'zod';
import { LatLngSchema } from './geo.schema';
import { PlaceDetailsParamsSchema } from './places.schema';

/** Longest trip name, counted after trimming. */
export const TRIP_NAME_MAX_LENGTH = 100;
/** Fewest and most days of one trip. */
export const TRIP_DAY_COUNT_MIN = 1;
export const TRIP_DAY_COUNT_MAX = 30;

const tripName = z.string().trim().min(1).max(TRIP_NAME_MAX_LENGTH);
/** A whole number of days; text such as `"3"` is refused, not converted. */
const tripDayCount = z
  .number()
  .int()
  .min(TRIP_DAY_COUNT_MIN)
  .max(TRIP_DAY_COUNT_MAX);
/** A real calendar date written `YYYY-MM-DD` (`2027-02-30` is refused), or null. */
const tripStartDate = z.iso.date().nullable();

/** Where the trip goes: what the map provider returned for the picked place. */
export const TripDestinationSchema = z.object({
  name: z.string().min(1),
  address: z.string(),
  location: LatLngSchema,
});
export type TripDestination = z.infer<typeof TripDestinationSchema>;

/** A trip in every response (OpenSpec change add-trips). */
export const TripSchema = z.object({
  id: z.uuid(),
  name: tripName,
  destination: TripDestinationSchema,
  dayCount: tripDayCount,
  startDate: tripStartDate,
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type Trip = z.infer<typeof TripSchema>;

/**
 * Body of `POST /trips`. `destinationPlaceId` is the `placeId` of a place
 * suggestion; the api looks the place up, so no name or location is sent.
 * Without a `name` the trip is named after its destination.
 */
export const CreateTripRequestSchema = z.object({
  destinationPlaceId: PlaceDetailsParamsSchema.shape.placeId,
  dayCount: tripDayCount,
  name: tripName.optional(),
  startDate: tripStartDate.optional(),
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
    startDate: tripStartDate.optional(),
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
