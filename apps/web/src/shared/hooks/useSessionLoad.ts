'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@shared/contexts/AuthContext';

/** Where a load is: running, answered with `data`, or failed with `error`. */
export type SessionLoadState<T> =
  | { status: 'loading' }
  | { status: 'loaded'; data: T }
  | { status: 'failed'; error: unknown };

interface SessionLoad<T> {
  state: SessionLoadState<T>;
  /** Runs the load again (the retry of a load error). */
  reload: () => void;
  /** Replaces the loaded data, for example with the answer of a save. */
  setData: (data: T) => void;
}

const LOADING = { status: 'loading' } as const;

/**
 * Loads data that belongs to the person. The load waits until the stored
 * session is restored, starts a guest session when there is none, and runs
 * again when the person changes (sign-in to another account, sign-out). When
 * the restore failed without a "no session" answer, no guest is started: the
 * load fails with that error, and `reload` restores the session again first.
 * `load` must keep its identity between renders (`useCallback` or a module
 * constant); its `signal` is aborted when the load is replaced.
 */
export const useSessionLoad = <T>(
  load: (signal: AbortSignal) => Promise<T>,
): SessionLoad<T> => {
  const { status, user, ensureSession } = useAuth();
  const [attempt, setAttempt] = useState(0);
  const [settled, setSettled] = useState<{
    key: string;
    state: SessionLoadState<T>;
  } | null>(null);
  const isSessionRestored = status !== 'loading';
  const userId = user?.id ?? null;
  // The answer of an older person or attempt is never shown.
  const key = `${userId ?? ''}:${attempt}`;

  useEffect(() => {
    if (!isSessionRestored) {
      return undefined;
    }
    const controller = new AbortController();
    const { signal } = controller;
    const run = async () => {
      try {
        const profile = await ensureSession();
        // A guest session was just started: the effect runs again for it.
        if (signal.aborted || profile.id !== userId) {
          return;
        }
        const data = await load(signal);
        if (!signal.aborted) {
          setSettled({ key, state: { status: 'loaded', data } });
        }
      } catch (error) {
        if (!signal.aborted) {
          setSettled({ key, state: { status: 'failed', error } });
        }
      }
    };
    run();
    return () => {
      controller.abort();
    };
  }, [isSessionRestored, userId, key, ensureSession, load]);

  const reload = useCallback(() => {
    setAttempt((current) => current + 1);
  }, []);

  const setData = useCallback(
    (data: T) => {
      setSettled({ key, state: { status: 'loaded', data } });
    },
    [key],
  );

  return {
    state: settled?.key === key ? settled.state : LOADING,
    reload,
    setData,
  };
};
