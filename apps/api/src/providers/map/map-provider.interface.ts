import type { LatLng } from '@travel/shared';

export interface Place {
  placeId: string;
  name: string;
  address: string;
  location: LatLng;
}

export interface Route {
  distanceMeters: number;
  durationSeconds: number;
  polyline: LatLng[];
}

/**
 * Port for any map vendor (Google Maps for the MVP). Business code depends on this
 * interface only, so tests use FakeMapProvider and a vendor switch is one adapter.
 */
export interface MapProvider {
  searchPlaces(query: string, near: LatLng): Promise<Place[]>;
  getPlace(placeId: string): Promise<Place | null>;
  distanceMatrix(points: LatLng[]): Promise<number[][]>;
  getRoute(ordered: LatLng[]): Promise<Route>;
}

export const MAP_PROVIDER = Symbol('MAP_PROVIDER');
