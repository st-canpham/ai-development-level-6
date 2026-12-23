## Why

With place search on the map (change `add-place-search`, issue #11), a person can pick a place before the browser answers the position request, for example while the permission prompt is still open. REQ-41-5 then moves the map to the person's position and the place they just picked leaves the view. Found by the review of `add-place-search`; kept as its own change because that change already holds 7 requirements. PBI-11 (issue #11).

Spec tier: **Quick** (1 modified requirement, web only, no new dependency).

## What Changes

- The map no longer moves to the person's position when a place picked in the place search is already shown; the marker "Vị trí của bạn" still appears.
- Nothing changes when no place is picked: the map centres on the position at zoom 13 as before.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `map`: REQ-41-5 gains the exception "unless a place picked in the place search is already shown" and one scenario.

## Impact

- **apps/web**: `TravelMap` (the position marker skips its camera jump while a place is selected).
- **apps/api**, **packages/**: unchanged.

## Out of scope

- Moving the map back to the person's position after the place is cleared.
- A "my location" button.

## Unchanged behavior

- REQ-41-1 to REQ-41-4, REQ-41-6 and REQ-41-7: style, notices, overview, and the position never leaving the browser.
- REQ-41-5 when no place is picked: the map centres on the position at zoom 13, the position is asked once.
- REQ-11-1 to REQ-11-7 of `add-place-search`.
