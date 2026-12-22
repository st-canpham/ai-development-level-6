'use client';

import { useTranslations } from 'next-intl';
import { CircleAlert } from 'lucide-react';
import { environment } from '@config/environment';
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

// Stub (L6 commit order): the UI contract only. The VietMap map, its load
// status, the position request and the position marker come with the
// implementation commit.
export const TravelMap = () => {
  const t = useTranslations('map');

  if (environment.vietmapTilemapKey.trim().length === 0) {
    return <MapNotice message={t('missingKey')} />;
  }

  return (
    <div
      role="region"
      aria-label={t('regionLabel')}
      aria-busy="true"
      className="h-[70vh] w-full overflow-hidden rounded-lg border"
    />
  );
};
