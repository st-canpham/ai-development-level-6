'use client';

import { useEffect, useRef, useState } from 'react';
import { PLACE_QUERY_MIN_LENGTH, type PlaceSuggestion } from '@travel/shared';
import { VIETNAM_OVERVIEW_CENTER } from '@config/map';
import { useAuth } from '@shared/contexts/AuthContext';
import { PlaceService } from '@shared/services/place.service';

export type DestinationSearchStatus =
  'idle' | 'waiting' | 'loading' | 'listed' | 'failed';

/** Quiet time after the last key before a search is sent, as on `/map`. */
const SEARCH_WAIT_MS = 300;

const placeService = new PlaceService();

interface DestinationSearch {
  status: DestinationSearchStatus;
  suggestions: PlaceSuggestion[];
  /** Searches for `text` after the quiet time; under 2 characters clears. */
  search: (text: string) => void;
  /** Drops the suggestions and whatever search is waiting or in flight. */
  clear: () => void;
  /** Sends the failed search again. */
  retry: () => void;
}

/**
 * Destination suggestions of the create form, from the city search of the
 * api (`type=city`, REQ-46-10): sent 300 ms after the last key, never under 2 characters, each search
 * cancelling the one before it. Results rank near the Vietnam overview centre,
 * never near the person's position. A person who is not signed in searches as
 * a guest.
 */
export const useDestinationSearch = (): DestinationSearch => {
  const { ensureSession } = useAuth();
  const [status, setStatus] = useState<DestinationSearchStatus>('idle');
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const waitRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestRef = useRef<AbortController | null>(null);
  const retryRef = useRef<(() => void) | null>(null);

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

  const send = (query: string) => {
    cancelPending();
    const controller = new AbortController();
    requestRef.current = controller;
    retryRef.current = () => {
      send(query);
    };
    setStatus('loading');
    ensureSession()
      .then(() =>
        placeService.autocomplete(
          {
            q: query,
            lat: VIETNAM_OVERVIEW_CENTER.lat,
            lng: VIETNAM_OVERVIEW_CENTER.lng,
            type: 'city',
          },
          controller.signal,
        ),
      )
      .then((found) => {
        if (controller.signal.aborted) {
          return;
        }
        setSuggestions(found);
        setStatus('listed');
      })
      .catch(() => {
        // A cancelled search was replaced by a newer one: not a failure.
        if (controller.signal.aborted) {
          return;
        }
        setSuggestions([]);
        setStatus('failed');
      });
  };

  const clear = () => {
    cancelPending();
    setSuggestions([]);
    setStatus('idle');
  };

  const search = (text: string) => {
    const query = text.trim();
    if (query.length < PLACE_QUERY_MIN_LENGTH) {
      clear();
      return;
    }
    cancelPending();
    setStatus('waiting');
    waitRef.current = setTimeout(() => {
      waitRef.current = null;
      send(query);
    }, SEARCH_WAIT_MS);
  };

  const retry = () => {
    retryRef.current?.();
  };

  return { status, suggestions, search, clear, retry };
};
