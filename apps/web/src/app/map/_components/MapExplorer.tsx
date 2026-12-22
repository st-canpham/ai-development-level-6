'use client';

import { useState } from 'react';
import type { LatLng, PlaceResponse } from '@travel/shared';
import { VIETNAM_OVERVIEW_CENTER } from '@config/map';
import { PlaceSearch } from './PlaceSearch';
import { SelectedPlace } from './SelectedPlace';
import { TravelMap } from './TravelMap';

/**
 * The `/map` screen: place search and the picked place above the map. Holds
 * the picked place, which the panel and the map marker both show, and the map
 * centre, near which a search ranks its results.
 */
export const MapExplorer = () => {
  const [selectedPlace, setSelectedPlace] = useState<PlaceResponse | null>(
    null,
  );
  // Stays the Vietnam overview centre when no map is shown.
  const [mapCenter, setMapCenter] = useState<LatLng>(VIETNAM_OVERVIEW_CENTER);

  return (
    <>
      <PlaceSearch near={mapCenter} onSelect={setSelectedPlace} />
      <SelectedPlace place={selectedPlace} />
      <TravelMap selectedPlace={selectedPlace} onCenterChange={setMapCenter} />
    </>
  );
};
