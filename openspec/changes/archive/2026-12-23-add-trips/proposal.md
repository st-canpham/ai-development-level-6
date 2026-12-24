## Why

A person can find a place on the map (#11) but has nowhere to keep a plan: nothing is saved between visits. Issue #46 (PBI-46), the first of epic #45, adds the trip: a destination, a number of days and optional dates, the container that places are added to day by day in #47 and that the map draws in #48.

The entry point follows the planners people already know: the home page asks "where to?" and for optional dates, and one click starts the plan.

Spec tier: **Full** (7 requirements, new data model, api and web).

## What Changes

- New table `trips`: owner, optional name, the VietMap `ref_id` of the destination, number of days, optional start date.
- `POST /trips` takes a `destinationPlaceId` from the place search. Of VietMap's data only that reference is stored: the name, address and location of the destination are read through the `MAP_PROVIDER` port for each response, and a response carries `destination: null` when the provider cannot return them. The name is optional and stays `null` until the person names the trip; the web then shows the destination's name.
- api: `POST /trips`, `GET /trips`, `GET /trips/:tripId`, `PATCH /trips/:tripId`, `DELETE /trips/:tripId`, all behind the access token; a guest session is enough.
- A trip is visible to its owner only; a missing trip and another person's trip get the same `404 RESOURCE_NOT_FOUND` (REQ-13-7).
- The trips of a guest move with the guest when it signs in with Google: the trips module registers the transfer that `add-guest-and-google-sign-in` left a hook for.
- shared: Zod schemas for the trip, the create and update bodies and the list.
- web: the home page `/` becomes the create form: a destination box with VietMap suggestions (the search of #11), optional "Ngày đi" and "Ngày về", and a "Số ngày" box shown while no dates are chosen. Page `/trips` ("Chuyến đi của tôi": the list), page `/trips/[tripId]` (name, "Ngày 1" to "Ngày N" with the calendar date when the trip has a start date, edit and delete), a "Chuyến đi" link in the header, `vi`/`en` messages.

## Capabilities

### New Capabilities

- `trips`: creating, reading, changing and deleting a person's own trips (destination, name, number of days, optional start date).

### Modified Capabilities

None. `auth` keeps REQ-13-3 and REQ-13-7 as written; this change is the first owned data that exercises them.

## Impact

- `packages/db`: `trips` table and one migration.
- `packages/shared`: `trips.schema.ts`.
- `apps/api`: `modules/trips` (controller, service, DTOs, repository port with Drizzle and in-memory adapters, guest transfer), `AuthModule` gets the trips transfer in `OWNED_RESOURCE_TRANSFERS`, `AppModule`.
- `apps/web`: home page `/`, routes `/trips` and `/trips/[tripId]`, `trip.service.ts`, header link, `messages/{vi,en}/trips.json`, shadcn `input`, `label` and `card` if missing.
- No new env variable. With `MAP_PROVIDER=vietmap`, one Place v4 call (1 transaction) per trip in every response: creating, opening or changing a trip costs 1, listing N trips costs N.
- `CLAUDE.md` is unchanged: the rule to store only the VietMap `ref_id` until the terms are confirmed in writing holds (owner's decision of 2026-12-23, after review of PR #51).

## Out of scope

- Adding places to a day and what happens to them when the number of days shrinks (#47).
- Drawing the trip on the map (#48) and reordering (#49).
- Sharing a trip or editing it with other people (phase 3).
- Changing the destination of an existing trip, a cover image, notes, a budget.
- Limiting the destination suggestions to cities or provinces: any place the search returns can be a destination.
- A calendar range picker: the two dates are native date inputs.
- Paging of the trip list and a limit on the number of trips per person.
- Grouping the list into upcoming and past trips.

## Unchanged behavior

- Guest sessions, Google sign-in, refresh and sign-out answer as before (REQ-13-1 to REQ-13-6); a guest without trips signs in exactly as today.
- The home page keeps its link to `/map`.
- `/map`, place search and the position rules (REQ-41-1 to REQ-41-7, REQ-11-1 to REQ-11-7) are untouched.
- `GET /health` and `GET /me` are untouched.
