import { Injectable } from '@nestjs/common';
import type { LatLng } from '@travel/shared';
import type {
  AutocompletePlacesInput,
  MapProvider,
  Place,
  PlaceSuggestion,
  Route,
} from './map-provider.interface';

const EARTH_RADIUS_METERS = 6_371_000;

const straightLineMeters = (a: LatLng, b: LatLng): number => {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(h));
};

/** Deterministic in-memory provider for tests and offline development. */
@Injectable()
export class FakeMapProvider implements MapProvider {
  /**
   * `places` answer a search without a type, `cities` a city search
   * (REQ-46-8); `getPlace` knows both.
   */
  constructor(
    private readonly places: Place[] = [],
    private readonly cities: Place[] = [],
  ) {}

  /**
   * Places whose name contains the query, in the order they were given. A
   * search without a type never matches a city.
   */
  async autocompletePlaces(
    input: AutocompletePlacesInput,
  ): Promise<PlaceSuggestion[]> {
    // The city search (REQ-46-8) comes with the green step.
    if (input.type === 'city') throw new Error('not implemented');
    const wanted = input.query.trim().toLowerCase();
    return this.places
      .filter((place) => place.name.toLowerCase().includes(wanted))
      .map(({ placeId, name, address }) => ({ placeId, name, address }));
  }

  async getPlace(placeId: string): Promise<Place | null> {
    return (
      [...this.places, ...this.cities].find(
        (place) => place.placeId === placeId,
      ) ?? null
    );
  }

  async distanceMatrix(points: LatLng[]): Promise<number[][]> {
    return points.map((from) =>
      points.map((to) => straightLineMeters(from, to)),
    );
  }

  async getRoute(ordered: LatLng[]): Promise<Route> {
    const distanceMeters = ordered.slice(1).reduce((sum, point, index) => {
      const previous = ordered[index] as LatLng;
      return sum + straightLineMeters(previous, point);
    }, 0);
    return { distanceMeters, durationSeconds: 0, polyline: ordered };
  }
}
