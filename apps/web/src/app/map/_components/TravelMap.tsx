'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { CircleAlert } from 'lucide-react';
import {
  APILoadingStatus,
  APIProvider,
  Map as GoogleMap,
  useApiLoadingStatus,
} from '@vis.gl/react-google-maps';
import { environment } from '@config/environment';
import { DEFAULT_MAP_CENTER, DEFAULT_MAP_ZOOM } from '@config/map';
import { Alert, AlertDescription } from '@shared/components/ui/alert';

interface MapNoticeProps {
  message: string;
}

const MapNotice = ({ message }: MapNoticeProps) => (
  <Alert variant="destructive">
    <CircleAlert aria-hidden />
    <AlertDescription>{message}</AlertDescription>
  </Alert>
);

const FAILED_STATUSES: string[] = [
  APILoadingStatus.FAILED,
  APILoadingStatus.AUTH_FAILURE,
];

// Google calls this global when it rejects the key (invalid, wrong referrer,
// API not enabled); the library only reports a script that fails to load.
const AUTH_FAILURE_CALLBACK = 'gm_authFailure';
type WindowWithAuthFailure = Window &
  Partial<Record<typeof AUTH_FAILURE_CALLBACK, () => void>>;

const MapLoadNotice = () => {
  const t = useTranslations('map');
  const status = useApiLoadingStatus();
  const [hasAuthFailure, setHasAuthFailure] = useState(false);

  useEffect(() => {
    const target = window as WindowWithAuthFailure;
    target[AUTH_FAILURE_CALLBACK] = () => setHasAuthFailure(true);
    return () => {
      delete target[AUTH_FAILURE_CALLBACK];
    };
  }, []);

  if (!hasAuthFailure && !FAILED_STATUSES.includes(status)) {
    return null;
  }
  return <MapNotice message={t('loadError')} />;
};

export const TravelMap = () => {
  const t = useTranslations('map');

  if (environment.googleMapsKey.length === 0) {
    return <MapNotice message={t('missingKey')} />;
  }

  return (
    <APIProvider apiKey={environment.googleMapsKey}>
      <MapLoadNotice />
      <GoogleMap
        className="h-[70vh] w-full overflow-hidden rounded-lg border"
        defaultCenter={DEFAULT_MAP_CENTER}
        defaultZoom={DEFAULT_MAP_ZOOM}
      />
    </APIProvider>
  );
};
