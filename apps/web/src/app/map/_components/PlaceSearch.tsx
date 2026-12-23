'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { CircleAlert } from 'lucide-react';
import {
  PLACE_QUERY_MAX_LENGTH,
  PLACE_QUERY_MIN_LENGTH,
  type LatLng,
  type PlaceResponse,
  type PlaceSuggestion,
} from '@travel/shared';
import { Alert, AlertDescription } from '@shared/components/ui/alert';
import { Button } from '@shared/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from '@shared/components/ui/command';
import { useAuth } from '@shared/contexts/AuthContext';
import { PlaceService } from '@shared/services/place.service';

/** States of the search box (design.md, flow 4). */
export type PlaceSearchStatus =
  'idle' | 'waiting' | 'loading' | 'listed' | 'failed';

/** Quiet time after the last key before a search is sent. */
const SEARCH_WAIT_MS = 300;

const placeService = new PlaceService();

interface PlaceSearchProps {
  /**
   * Suggestions near this point rank first: the picked place or the map
   * centre the person chose, never the person's position.
   */
  near: LatLng;
  /** Called with the place of the picked suggestion, once it is loaded. */
  onSelect: (place: PlaceResponse) => void;
}

/**
 * Search box for places: a combobox with its listbox of suggestions. A search
 * is sent 300 ms after the last key, never under 2 characters, and cancels the
 * one before it; picking a suggestion loads the place with its coordinates.
 */
export const PlaceSearch = ({ near, onSelect }: PlaceSearchProps) => {
  const t = useTranslations('places');
  const { ensureSession } = useAuth();
  const optionId = useId();
  const [text, setText] = useState('');
  const [status, setStatus] = useState<PlaceSearchStatus>('idle');
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  // The centre at the time a search is sent; a map move alone sends nothing.
  const nearRef = useRef(near);
  const waitRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestRef = useRef<AbortController | null>(null);
  const retryRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    nearRef.current = near;
  }, [near]);

  const cancelPending = () => {
    if (waitRef.current !== null) {
      clearTimeout(waitRef.current);
      waitRef.current = null;
    }
    requestRef.current?.abort();
    requestRef.current = null;
  };

  useEffect(
    () => () => {
      if (waitRef.current !== null) {
        clearTimeout(waitRef.current);
      }
      requestRef.current?.abort();
    },
    [],
  );

  // Runs one api call as the only one in flight, and keeps it for the retry.
  const run = (call: (signal: AbortSignal) => Promise<void>) => {
    cancelPending();
    const controller = new AbortController();
    requestRef.current = controller;
    retryRef.current = () => {
      run(call);
    };
    setStatus('loading');
    // A person who is not signed in searches as a guest.
    ensureSession()
      .then(() => call(controller.signal))
      .catch(() => {
        // A cancelled call was replaced by a newer one: not a failure.
        if (controller.signal.aborted) {
          return;
        }
        setSuggestions([]);
        setStatus('failed');
      });
  };

  const search = (query: string) => {
    run(async (signal) => {
      const found = await placeService.autocomplete(
        { q: query, lat: nearRef.current.lat, lng: nearRef.current.lng },
        signal,
      );
      if (signal.aborted) {
        return;
      }
      setSuggestions(found);
      setStatus('listed');
    });
  };

  const handleValueChange = (value: string) => {
    setText(value);
    cancelPending();
    const query = value.trim();
    if (query.length < PLACE_QUERY_MIN_LENGTH) {
      setSuggestions([]);
      setStatus('idle');
      return;
    }
    setStatus('waiting');
    waitRef.current = setTimeout(() => {
      waitRef.current = null;
      search(query);
    }, SEARCH_WAIT_MS);
  };

  const handleSelect = (suggestion: PlaceSuggestion) => {
    run(async (signal) => {
      const place = await placeService.getPlace(suggestion.placeId, signal);
      if (signal.aborted) {
        return;
      }
      setText(place.name);
      setSuggestions([]);
      setStatus('idle');
      onSelect(place);
    });
  };

  const handleRetry = () => {
    retryRef.current?.();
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
          maxLength={PLACE_QUERY_MAX_LENGTH}
          value={text}
          onValueChange={handleValueChange}
        />
        <CommandList label={t('searchLabel')}>
          {status === 'listed' && suggestions.length === 0 && (
            <CommandEmpty>{t('noResults')}</CommandEmpty>
          )}
          {suggestions.map((suggestion, index) => (
            <CommandItem
              key={suggestion.placeId}
              value={suggestion.placeId}
              aria-labelledby={`${optionId}-${index}-name`}
              aria-describedby={`${optionId}-${index}-address`}
              className="flex-col items-start gap-0"
              onSelect={() => {
                handleSelect(suggestion);
              }}
            >
              <span id={`${optionId}-${index}-name`} className="font-medium">
                {suggestion.name}
              </span>
              <span
                id={`${optionId}-${index}-address`}
                className="text-xs text-muted-foreground"
              >
                {suggestion.address}
              </span>
            </CommandItem>
          ))}
        </CommandList>
        {suggestions.length > 0 && (
          <p className="border-t px-3 py-2 text-xs text-muted-foreground">
            {t('attribution')}
          </p>
        )}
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
