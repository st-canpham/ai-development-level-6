import { describe, expect, it } from 'vitest';
import {
  initialMapViewState,
  isInsidePositionPrivacyRadius,
  POSITION_PRIVACY_RADIUS_METERS,
  userMapViewState,
  vietmapStyleUrl,
} from './map';

// OpenSpec change switch-map-to-vietmap (PBI-41): the pure helpers that decide
// which style the map loads and which view it takes.

// The raster style of VietMap: MapLibre cannot parse the tiles of its vector
// styles (`maps/styles/tm/style.json` was the first choice).
const STYLE_URL = 'https://maps.vietmap.vn/api/maps/raster/styles.json';

describe('REQ-41-1 VietMap map on the map page', () => {
  it('REQ-41-1: builds the style URL with the tilemap key tm-key-123', () => {
    expect(vietmapStyleUrl('tm-key-123')).toBe(
      'https://maps.vietmap.vn/api/maps/raster/styles.json?apikey=tm-key-123',
    );
  });

  it('REQ-41-1: encodes the key `a b&c=d` in the style URL', () => {
    expect(vietmapStyleUrl('a b&c=d')).toBe(
      'https://maps.vietmap.vn/api/maps/raster/styles.json?apikey=a%20b%26c%3Dd',
    );
  });

  it('REQ-41-1: drops the 2 spaces on each side of the key', () => {
    expect(vietmapStyleUrl('  tm-key-123  ')).toBe(
      'https://maps.vietmap.vn/api/maps/raster/styles.json?apikey=tm-key-123',
    );
  });

  it.each([
    ['a tab and a newline around the key', '\ttm-key-123\n', 'tm-key-123'],
    ['a space inside the key (kept, encoded)', ' a b ', 'a%20b'],
    ['a key of one character', 'k', 'k'],
    ['`?`, `#`, `/` and `+` in the key', 'a?b#c/d+e', 'a%3Fb%23c%2Fd%2Be'],
  ])('REQ-41-1: trims first, then encodes: %s', (_label, key, encoded) => {
    expect(vietmapStyleUrl(key)).toBe(`${STYLE_URL}?apikey=${encoded}`);
  });

  it('REQ-41-1: opens on the Vietnam overview, longitude first', () => {
    expect(initialMapViewState()).toEqual({
      longitude: 106,
      latitude: 16,
      zoom: 5,
    });
  });
});

describe('REQ-41-2 notice when the tilemap key is missing', () => {
  it('REQ-41-2: has no style URL for the empty key', () => {
    expect(vietmapStyleUrl('')).toBeNull();
  });

  it('REQ-41-2: has no style URL for a key of 3 spaces', () => {
    expect(vietmapStyleUrl('   ')).toBeNull();
  });

  it.each([
    ['1 space', ' '],
    ['a tab', '\t'],
    ['a newline', '\n'],
    ['a space, a tab and a newline', ' \t\n'],
  ])('REQ-41-2: has no style URL for a key of only %s', (_label, key) => {
    expect(vietmapStyleUrl(key)).toBeNull();
  });
});

describe('REQ-41-5 map moves to the position of the person', () => {
  it('REQ-41-5: centres on Ha Noi (21.0285, 105.8542) at zoom 13', () => {
    expect(userMapViewState({ lat: 21.0285, lng: 105.8542 })).toEqual({
      longitude: 105.8542,
      latitude: 21.0285,
      zoom: 13,
    });
  });

  it.each([
    ['the south-west corner', 8, 102],
    ['the north-east corner', 23.5, 110],
    ['the north-west corner', 23.5, 102],
    ['the south-east corner', 8, 110],
    ['the south edge', 8, 105],
    ['the north edge', 23.5, 105],
    ['the west edge', 16, 102],
    ['the east edge', 16, 110],
    ['just inside the south edge', 8.0001, 105],
    ['just inside the north edge', 23.4999, 105],
    ['just inside the west edge', 16, 102.0001],
    ['just inside the east edge', 16, 109.9999],
  ])(
    'REQ-41-5: %s of the Vietnam box (%d, %d) is inside',
    (_label, lat, lng) => {
      expect(userMapViewState({ lat, lng })).toEqual({
        longitude: lng,
        latitude: lat,
        zoom: 13,
      });
    },
  );
});

describe('REQ-41-6 map stays on the overview without a position', () => {
  it('REQ-41-6: has no view for Bangkok (13.7563, 100.5018)', () => {
    expect(userMapViewState({ lat: 13.7563, lng: 100.5018 })).toBeNull();
  });

  it('REQ-41-6: has no view for Singapore (1.3521, 103.8198)', () => {
    expect(userMapViewState({ lat: 1.3521, lng: 103.8198 })).toBeNull();
  });

  it.each([
    ['south', 7.9999, 105],
    ['north', 23.5001, 105],
    ['west', 16, 101.9999],
    ['east', 16, 110.0001],
  ])(
    'REQ-41-6: has no view just outside the %s edge (%d, %d)',
    (_label, lat, lng) => {
      expect(userMapViewState({ lat, lng })).toBeNull();
    },
  );

  it.each([
    ['latitude and longitude swapped for Ha Noi', 105.8542, 21.0285],
    ['the origin', 0, 0],
    ['south and west of the box', 7.9999, 101.9999],
    ['north and east of the box', 23.5001, 110.0001],
    ['the southern hemisphere at a Vietnam longitude', -16, 106],
    ['the western hemisphere at a Vietnam latitude', 16, -106],
  ])('REQ-41-6: has no view for %s (%d, %d)', (_label, lat, lng) => {
    expect(userMapViewState({ lat, lng })).toBeNull();
  });
});

// OpenSpec change add-place-search, task 4c (REQ-41-7): a map centre less than
// 5000 m from the person's position never becomes a place-search centre.

/** Ha Noi, the position of the spec scenarios. */
const HA_NOI = { lat: 21.0285, lng: 105.8542 };
const MEAN_EARTH_RADIUS_METERS = 6371000;
/**
 * The tests stand this far on each side of the 5000 m limit, so they hold for
 * any usual distance formula (haversine, equirectangular) and Earth radius.
 */
const JUST_INSIDE_METERS = 4990;
const JUST_OUTSIDE_METERS = 5010;

/** Degrees of latitude of a great-circle distance along a meridian. */
const latitudeDegreesOf = (meters: number): number =>
  (meters / MEAN_EARTH_RADIUS_METERS) * (180 / Math.PI);

/** Degrees of longitude of a distance along the parallel of `latitude`. */
const longitudeDegreesOf = (meters: number, latitude: number): number =>
  latitudeDegreesOf(meters) / Math.cos((latitude * Math.PI) / 180);

const northOfHaNoi = (meters: number): { lat: number; lng: number } => ({
  lat: HA_NOI.lat + latitudeDegreesOf(meters),
  lng: HA_NOI.lng,
});

const southOfHaNoi = (meters: number): { lat: number; lng: number } => ({
  lat: HA_NOI.lat - latitudeDegreesOf(meters),
  lng: HA_NOI.lng,
});

const eastOfHaNoi = (meters: number): { lat: number; lng: number } => ({
  lat: HA_NOI.lat,
  lng: HA_NOI.lng + longitudeDegreesOf(meters, HA_NOI.lat),
});

const westOfHaNoi = (meters: number): { lat: number; lng: number } => ({
  lat: HA_NOI.lat,
  lng: HA_NOI.lng - longitudeDegreesOf(meters, HA_NOI.lat),
});

describe('REQ-41-7 a map centre near the position is not a search centre', () => {
  it('REQ-41-7: the privacy radius is 5000 m', () => {
    expect(POSITION_PRIVACY_RADIUS_METERS).toBe(5000);
  });

  it('REQ-41-7: the position itself (21.0285, 105.8542) is inside the radius', () => {
    expect(isInsidePositionPrivacyRadius({ ...HA_NOI }, HA_NOI)).toBe(true);
  });

  it.each([
    ['1 m north', northOfHaNoi(1)],
    ['4990 m north', northOfHaNoi(JUST_INSIDE_METERS)],
    ['4990 m south', southOfHaNoi(JUST_INSIDE_METERS)],
    ['4990 m east', eastOfHaNoi(JUST_INSIDE_METERS)],
    ['4990 m west', westOfHaNoi(JUST_INSIDE_METERS)],
  ])(
    'REQ-41-7: a centre %s of 21.0285, 105.8542 is inside the radius',
    (_label, center) => {
      expect(isInsidePositionPrivacyRadius(center, HA_NOI)).toBe(true);
    },
  );

  it.each([
    ['5010 m north', northOfHaNoi(JUST_OUTSIDE_METERS)],
    ['5010 m south', southOfHaNoi(JUST_OUTSIDE_METERS)],
    ['5010 m east', eastOfHaNoi(JUST_OUTSIDE_METERS)],
    ['5010 m west', westOfHaNoi(JUST_OUTSIDE_METERS)],
  ])(
    'REQ-41-7: a centre %s of 21.0285, 105.8542 is outside the radius',
    (_label, center) => {
      expect(isInsidePositionPrivacyRadius(center, HA_NOI)).toBe(false);
    },
  );

  it('REQ-41-7: a centre in Da Nang (16.0611, 108.2272) is outside the radius of Ha Noi', () => {
    expect(
      isInsidePositionPrivacyRadius({ lat: 16.0611, lng: 108.2272 }, HA_NOI),
    ).toBe(false);
  });

  it('REQ-41-7: the overview centre (16, 106) is outside the radius of Ha Noi', () => {
    expect(isInsidePositionPrivacyRadius({ lat: 16, lng: 106 }, HA_NOI)).toBe(
      false,
    );
  });

  it('REQ-41-7: 4990 m east is inside and 5010 m east is outside at the latitude of Ca Mau (9.1769, 105.1524) too', () => {
    const caMau = { lat: 9.1769, lng: 105.1524 };
    const eastOf = (meters: number): { lat: number; lng: number } => ({
      lat: caMau.lat,
      lng: caMau.lng + longitudeDegreesOf(meters, caMau.lat),
    });

    expect([
      isInsidePositionPrivacyRadius(eastOf(JUST_INSIDE_METERS), caMau),
      isInsidePositionPrivacyRadius(eastOf(JUST_OUTSIDE_METERS), caMau),
    ]).toEqual([true, false]);
  });
});
