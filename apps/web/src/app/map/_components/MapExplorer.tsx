'use client';

import { useState } from 'react';
import type { PlaceResponse } from '@travel/shared';
import { VIETNAM_OVERVIEW_CENTER } from '@config/map';
import { PlaceSearch } from './PlaceSearch';
import { SelectedPlace } from './SelectedPlace';
import { TravelMap } from './TravelMap';

/**
 * The `/map` screen: place search and the picked place above the map. Holds
 * the picked place, which the panel and the map marker both show.
 */
export const MapExplorer = () => {
  const [selectedPlace, setSelectedPlace] = useState<PlaceResponse | null>(
    null,
  );

  return (
    <>
      <PlaceSearch near={VIETNAM_OVERVIEW_CENTER} onSelect={setSelectedPlace} />
      <SelectedPlace place={selectedPlace} />
      <TravelMap selectedPlace={selectedPlace} />
    </>
  );
};
