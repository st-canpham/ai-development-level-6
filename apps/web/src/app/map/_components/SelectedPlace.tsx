import { useTranslations } from 'next-intl';
import type { PlaceResponse } from '@travel/shared';

interface SelectedPlaceProps {
  /** The picked place, or `null` when none is picked: nothing is rendered. */
  place: PlaceResponse | null;
}

/** Panel with the name and address of the picked place. */
export const SelectedPlace = ({ place }: SelectedPlaceProps) => {
  const t = useTranslations('places');

  if (place === null) {
    return null;
  }

  return (
    <div
      role="region"
      aria-label={t('selected')}
      className="flex flex-col gap-1 rounded-lg border p-4"
    >
      <p className="font-medium">{place.name}</p>
      <p className="text-sm text-muted-foreground">{place.address}</p>
      <p className="text-xs text-muted-foreground">{t('attribution')}</p>
    </div>
  );
};
