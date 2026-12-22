'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { CircleAlert, MapPin } from 'lucide-react';
import { Map as MapLibreMap, Marker, useMap } from '@vis.gl/react-maplibre';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { PlaceResponse } from '@travel/shared';
import { environment } from '@config/environment';
import {
  initialMapViewState,
  type MapViewState,
  userMapViewState,
  vietmapStyleUrl,
} from '@config/map';
import { Alert, AlertDescription } from '@shared/components/ui/alert';
import {
  type MapLoadEvent,
  type MapLoadStatus,
  nextMapLoadStatus,
} from './map-load-status';
import { requestUserPosition } from './user-position';

// MapLibre looks for its worker file next to its own module, which a bundle
// does not keep: the bundler emits the file and gives its URL here.
const MAPLIBRE_WORKER_URL = new URL(
  'maplibre-gl/dist/maplibre-gl-worker.mjs',
  import.meta.url,
).href;

interface MapNoticeProps {
  message: string;
}

const MapNotice = ({ message }: MapNoticeProps) => (
  <Alert variant="destructive">
    <CircleAlert aria-hidden />
    <AlertDescription>{message}</AlertDescription>
  </Alert>
);

interface UserLocationMarkerProps {
  view: MapViewState;
  label: string;
}

// Rendered inside the map, so the map exists when the effect runs.
const UserLocationMarker = ({ view, label }: UserLocationMarkerProps) => {
  const { current: map } = useMap();

  useEffect(() => {
    // A jump, not a flight: no animation, and no tiles of the zooms between.
    map?.jumpTo({ center: [view.longitude, view.latitude], zoom: view.zoom });
  }, [map, view]);

  return (
    <Marker longitude={view.longitude} latitude={view.latitude} anchor="center">
      <span
        role="img"
        aria-label={label}
        className="block size-4 rounded-full border-2 border-background bg-primary shadow-md"
      />
    </Marker>
  );
};

interface PlaceMarkerProps {
  place: PlaceResponse;
}

// Stub: the marker only. Flying the map to the place (zoom 16) is not
// implemented.
const PlaceMarker = ({ place }: PlaceMarkerProps) => (
  <Marker
    longitude={place.location.lng}
    latitude={place.location.lat}
    anchor="bottom"
  >
    <MapPin
      role="img"
      aria-label={place.name}
      className="size-8 fill-destructive text-background drop-shadow-md"
    />
  </Marker>
);

interface VietmapViewProps {
  styleUrl: string;
  selectedPlace: PlaceResponse | null;
}

// Owns the map, its load status and the position of the person. Rendered only
// with a style URL, so without a tilemap key nothing here runs.
const VietmapView = ({ styleUrl, selectedPlace }: VietmapViewProps) => {
  const t = useTranslations('map');
  const [status, setStatus] = useState<MapLoadStatus>('loading');
  // The position stays in this state: it is never sent anywhere or stored.
  const [userView, setUserView] = useState<MapViewState | null>(null);
  const hasAskedPosition = useRef(false);

  useEffect(() => {
    // React strict mode runs this effect twice in dev: the browser is asked
    // once. There is no cleanup, so the one answer always reaches the state.
    if (hasAskedPosition.current) {
      return;
    }
    hasAskedPosition.current = true;
    void requestUserPosition(navigator.geolocation).then((position) => {
      setUserView(position === null ? null : userMapViewState(position));
    });
  }, []);

  const handleMapEvent = (event: MapLoadEvent) => {
    setStatus((current) => nextMapLoadStatus(current, event));
  };

  const handleLoad = () => {
    handleMapEvent('load');
  };

  const handleError = () => {
    handleMapEvent('error');
  };

  return (
    <>
      {status === 'failed' && <MapNotice message={t('loadError')} />}
      <div
        role="region"
        aria-label={t('regionLabel')}
        aria-busy={status === 'loading'}
        className="h-[70vh] w-full overflow-hidden rounded-lg border"
      >
        <MapLibreMap
          mapStyle={styleUrl}
          initialViewState={initialMapViewState()}
          workerUrl={MAPLIBRE_WORKER_URL}
          onLoad={handleLoad}
          onError={handleError}
        >
          {userView !== null && (
            <UserLocationMarker view={userView} label={t('userLocation')} />
          )}
          {selectedPlace !== null && <PlaceMarker place={selectedPlace} />}
        </MapLibreMap>
      </div>
    </>
  );
};

interface TravelMapProps {
  /** The picked place: shown as a marker named by the place name. */
  selectedPlace?: PlaceResponse | null;
}

export const TravelMap = ({ selectedPlace = null }: TravelMapProps) => {
  const t = useTranslations('map');
  const styleUrl = vietmapStyleUrl(environment.vietmapTilemapKey);

  if (styleUrl === null) {
    return <MapNotice message={t('missingKey')} />;
  }

  return <VietmapView styleUrl={styleUrl} selectedPlace={selectedPlace} />;
};
