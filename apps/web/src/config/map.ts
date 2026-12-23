import type { LatLng } from '@travel/shared';

/**
 * VietMap's raster street map style (PNG tiles); the tilemap key goes in
 * `apikey`. Raster because MapLibre cannot read the tiles of VietMap's vector
 * styles.
 */
export const VIETMAP_STYLE_URL =
  'https://maps.vietmap.vn/api/maps/raster/styles.json';

/** The whole of Vietnam: the view until the person's position is known. */
export const VIETNAM_OVERVIEW_CENTER: LatLng = { lat: 16, lng: 106 };
export const VIETNAM_OVERVIEW_ZOOM = 5;

/** Zoom of the map once it is centred on the person's position. */
export const USER_LOCATION_ZOOM = 13;

/** Zoom of the map once it has flown to a picked place. */
export const PLACE_ZOOM = 16;

/**
 * A position inside this box (edges included) is worth centring the map on.
 * A view default only, not a business rule: nothing in the api depends on it.
 */
export const VIETNAM_BOUNDS = {
  minLat: 8,
  maxLat: 23.5,
  minLng: 102,
  maxLng: 110,
};

/** View of the map in MapLibre's order: longitude first. */
export interface MapViewState {
  longitude: number;
  latitude: number;
  zoom: number;
}

/** Style URL for a tilemap key, or `null` when the key is empty or blank. */
export const vietmapStyleUrl = (key: string): string | null => {
  const trimmedKey = key.trim();
  if (trimmedKey.length === 0) {
    return null;
  }
  return `${VIETMAP_STYLE_URL}?apikey=${encodeURIComponent(trimmedKey)}`;
};

/** First view of the map: the Vietnam overview. */
export const initialMapViewState = (): MapViewState => ({
  longitude: VIETNAM_OVERVIEW_CENTER.lng,
  latitude: VIETNAM_OVERVIEW_CENTER.lat,
  zoom: VIETNAM_OVERVIEW_ZOOM,
});

/** View centred on `position`, or `null` when it is outside the Vietnam box. */
export const userMapViewState = (position: LatLng): MapViewState | null => {
  const isInsideVietnamBox =
    position.lat >= VIETNAM_BOUNDS.minLat &&
    position.lat <= VIETNAM_BOUNDS.maxLat &&
    position.lng >= VIETNAM_BOUNDS.minLng &&
    position.lng <= VIETNAM_BOUNDS.maxLng;
  if (!isInsideVietnamBox) {
    return null;
  }
  return {
    longitude: position.lng,
    latitude: position.lat,
    zoom: USER_LOCATION_ZOOM,
  };
};

/**
 * A map centre closer than this to the person's position is treated as the
 * position itself and never becomes a place-search centre (REQ-41-7).
 */
export const POSITION_PRIVACY_RADIUS_METERS = 5000;

const MEAN_EARTH_RADIUS_METERS = 6371000;

const toRadians = (degrees: number): number => (degrees * Math.PI) / 180;

/** True when `center` is less than the privacy radius from `position`. */
export const isInsidePositionPrivacyRadius = (
  center: { lat: number; lng: number },
  position: { lat: number; lng: number },
): boolean => {
  // Haversine great-circle distance.
  const centerLat = toRadians(center.lat);
  const positionLat = toRadians(position.lat);
  const halfLatDelta = (positionLat - centerLat) / 2;
  const halfLngDelta = toRadians(position.lng - center.lng) / 2;
  const haversine =
    Math.sin(halfLatDelta) ** 2 +
    Math.cos(centerLat) * Math.cos(positionLat) * Math.sin(halfLngDelta) ** 2;
  const distanceMeters =
    2 * MEAN_EARTH_RADIUS_METERS * Math.asin(Math.sqrt(haversine));
  return distanceMeters < POSITION_PRIVACY_RADIUS_METERS;
};
