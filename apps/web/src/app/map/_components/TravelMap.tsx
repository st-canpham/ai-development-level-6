'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { CircleAlert, MapPin } from 'lucide-react';
import {
  Map as MapLibreMap,
  Marker,
  useMap,
  type ViewStateChangeEvent,
} from '@vis.gl/react-maplibre';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { LatLng, PlaceResponse } from '@travel/shared';
import { environment } from '@config/environment';
import {
  initialMapViewState,
  isInsidePositionPrivacyRadius,
  type MapViewState,
  PLACE_ZOOM,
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
  /** `false` while a picked place is shown: the map stays on the place. */
  shouldCenter: boolean;
}

// Rendered inside the map, so the map exists when the effect runs.
const UserLocationMarker = ({
  view,
  label,
  shouldCenter,
}: UserLocationMarkerProps) => {
  const { current: map } = useMap();

  useEffect(() => {
    if (!shouldCenter) {
      return;
    }
    // A jump, not a flight: no animation, and no tiles of the zooms between.
    map?.jumpTo({ center: [view.longitude, view.latitude], zoom: view.zoom });
  }, [map, view, shouldCenter]);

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

// Rendered inside the map, so the map exists when the effect runs. `place` is
// a new object for every pick, so picking flies the map each time.
const PlaceMarker = ({ place }: PlaceMarkerProps) => {
  const { current: map } = useMap();

  useEffect(() => {
    map?.flyTo({
      center: [place.location.lng, place.location.lat],
      zoom: PLACE_ZOOM,
    });
  }, [map, place]);

  return (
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
};

interface VietmapViewProps {
  styleUrl: string;
  selectedPlace: PlaceResponse | null;
  onUserMove?: (center: LatLng) => void;
}

// Owns the map, its load status and the position of the person. Rendered only
// with a style URL, so without a tilemap key nothing here runs.
const VietmapView = ({
  styleUrl,
  selectedPlace,
  onUserMove,
}: VietmapViewProps) => {
  const t = useTranslations('map');
  const [status, setStatus] = useState<MapLoadStatus>('loading');
  // The position stays in this state: it is never stored or sent to the api.
  // It moves the map, and neither a move the page makes nor a hand move that
  // ends inside the privacy radius of it is reported (see handleMoveEnd), so
  // a place search cannot carry it either.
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

  const handleMoveEnd = (event: ViewStateChangeEvent) => {
    // Only a move by the person's hand carries the pointer, wheel, touch or
    // key event behind it. The jump to the person's position and the flight
    // to a picked place carry none and are not reported (REQ-41-7).
    if (event.originalEvent === undefined) {
      return;
    }
    const center: LatLng = {
      lat: event.viewState.latitude,
      lng: event.viewState.longitude,
    };
    // A hand move that stays near the person's position (a zoom, a nudge)
    // would give the position away: the search keeps its previous centre.
    if (
      userView !== null &&
      isInsidePositionPrivacyRadius(center, {
        lat: userView.latitude,
        lng: userView.longitude,
      })
    ) {
      return;
    }
    onUserMove?.(center);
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
          onMoveEnd={handleMoveEnd}
        >
          {userView !== null && (
            <UserLocationMarker
              view={userView}
              label={t('userLocation')}
              shouldCenter={selectedPlace === null}
            />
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
  /**
   * Called with the map centre after each move the person makes by hand
   * (drag, wheel, touch, keys); never for a move the page makes itself, and
   * never without a map.
   */
  onUserMove?: (center: LatLng) => void;
}

export const TravelMap = ({
  selectedPlace = null,
  onUserMove,
}: TravelMapProps) => {
  const t = useTranslations('map');
  const styleUrl = vietmapStyleUrl(environment.vietmapTilemapKey);

  if (styleUrl === null) {
    return <MapNotice message={t('missingKey')} />;
  }

  return (
    <VietmapView
      styleUrl={styleUrl}
      selectedPlace={selectedPlace}
      onUserMove={onUserMove}
    />
  );
};
