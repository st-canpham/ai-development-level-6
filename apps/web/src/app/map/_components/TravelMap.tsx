'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { CircleAlert } from 'lucide-react';
import { environment } from '@config/environment';
import {
  DEFAULT_MAP_CENTER,
  DEFAULT_MAP_ZOOM,
  GOONG_STYLE_URL,
} from '@config/map';
import { Alert, AlertDescription } from '@shared/components/ui/alert';
import '@goongmaps/goong-js/dist/goong-js.css';

interface MapNoticeProps {
  message: string;
}

const MapNotice = ({ message }: MapNoticeProps) => (
  <Alert variant="destructive">
    <CircleAlert aria-hidden />
    <AlertDescription>{message}</AlertDescription>
  </Alert>
);

export const TravelMap = () => {
  const t = useTranslations('map');
  const containerRef = useRef<HTMLDivElement>(null);
  const [hasLoadError, setHasLoadError] = useState(false);
  const hasMapKey = environment.goongMapKey.length > 0;

  useEffect(() => {
    if (!hasMapKey || !containerRef.current) {
      return undefined;
    }

    let map: { remove: () => void } | null = null;
    let isCancelled = false;

    // goong-js touches `window`, so it is loaded only in the browser.
    import('@goongmaps/goong-js').then(({ default: goongjs }) => {
      if (isCancelled || !containerRef.current) {
        return;
      }
      goongjs.accessToken = environment.goongMapKey;
      const instance = new goongjs.Map({
        container: containerRef.current,
        style: GOONG_STYLE_URL,
        center: DEFAULT_MAP_CENTER,
        zoom: DEFAULT_MAP_ZOOM,
      });
      instance.on('error', () => setHasLoadError(true));
      map = instance;
    });

    return () => {
      isCancelled = true;
      map?.remove();
    };
  }, [hasMapKey]);

  if (!hasMapKey) {
    return <MapNotice message={t('missingKey')} />;
  }

  return (
    <>
      {hasLoadError && <MapNotice message={t('loadError')} />}
      <div
        ref={containerRef}
        className="h-[70vh] w-full overflow-hidden rounded-lg border"
      />
    </>
  );
};
