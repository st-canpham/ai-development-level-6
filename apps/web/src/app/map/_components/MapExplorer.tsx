'use client';

import { useState } from 'react';
import type { LatLng, PlaceResponse } from '@travel/shared';
import { VIETNAM_OVERVIEW_CENTER } from '@config/map';
import { PlaceSearch } from './PlaceSearch';
import { SelectedPlace } from './SelectedPlace';
import { TravelMap } from './TravelMap';

/**
 * The `/map` screen: place search and the picked place above the map. Holds
 * the picked place, which the panel and the map marker both show, and the
 * point near which a search ranks its results.
 */
export const MapExplorer = () => {
  const [selectedPlace, setSelectedPlace] = useState<PlaceResponse | null>(
    null,
  );
  // Never the person's position (REQ-41-7): the later of the picked place and
  // the map centre after the person moved the map by hand, and the Vietnam
  // overview centre until either happens (and when no map is shown).
  const [searchCenter, setSearchCenter] = useState<LatLng>(
    VIETNAM_OVERVIEW_CENTER,
  );

  const handleSelect = (place: PlaceResponse) => {
    setSelectedPlace(place);
    // At once, not when the camera reaches the place.
    setSearchCenter(place.location);
  };

  return (
    <>
      <PlaceSearch near={searchCenter} onSelect={handleSelect} />
      <SelectedPlace place={selectedPlace} />
      <TravelMap selectedPlace={selectedPlace} onUserMove={setSearchCenter} />
    </>
  );
};
