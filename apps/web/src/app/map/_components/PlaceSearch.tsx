'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { CircleAlert } from 'lucide-react';
import type { LatLng, PlaceResponse } from '@travel/shared';
import { Alert, AlertDescription } from '@shared/components/ui/alert';
import { Button } from '@shared/components/ui/button';
import {
  Command,
  CommandInput,
  CommandList,
} from '@shared/components/ui/command';

/** States of the search box (design.md, flow 4). */
export type PlaceSearchStatus =
  'idle' | 'waiting' | 'loading' | 'listed' | 'failed';

interface PlaceSearchProps {
  /** Suggestions near this point rank first (the map centre). */
  near: LatLng;
  /** Called with the place of the picked suggestion, once it is loaded. */
  onSelect: (place: PlaceResponse) => void;
}

/**
 * Search box for places: a combobox with its listbox of suggestions.
 *
 * Stub: only the static structure is rendered. Typing, the 300 ms wait, the
 * requests, the suggestions (`option`s named by the place name), the
 * `noResults` text, the `attribution` text under the list and the retry are
 * not implemented.
 */
export const PlaceSearch = (props: PlaceSearchProps) => {
  void props;
  const t = useTranslations('places');
  const [status] = useState<PlaceSearchStatus>('idle');

  const handleRetry = () => {
    throw new Error('not implemented');
  };

  return (
    <div className="flex flex-col gap-2">
      <Command
        label={t('searchLabel')}
        shouldFilter={false}
        className="h-auto rounded-lg border"
      >
        <CommandInput
          aria-label={t('searchLabel')}
          placeholder={t('searchLabel')}
        />
        <CommandList label={t('searchLabel')} />
      </Command>
      {status === 'failed' && (
        <Alert variant="destructive">
          <CircleAlert aria-hidden />
          <AlertDescription>{t('loadError')}</AlertDescription>
          <Button
            variant="outline"
            size="sm"
            className="col-start-2 mt-2 w-fit"
            onClick={handleRetry}
          >
            {t('retry')}
          </Button>
        </Alert>
      )}
    </div>
  );
};
