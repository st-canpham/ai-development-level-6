'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import type { UserProfile } from '@travel/shared';
import { AuthService } from '@core/services/auth.service';
import {
  authSessionStore,
  type AuthSession,
} from '@core/services/auth-session.store';

export type AuthStatus = 'loading' | 'signedOut' | 'guest' | 'user';

interface AuthContextValue {
  status: AuthStatus;
  user: UserProfile | null;
  /**
   * The current user, or a new guest session when the session restore
   * answered "no session". Rejects, without starting a guest, when the
   * restore failed another way (network error, 5xx): a new guest would
   * replace the refresh cookie of a session that may still exist. A call
   * made after such a failure runs the restore again first.
   */
  ensureSession: () => Promise<UserProfile>;
  signInWithGoogle: (idToken: string) => Promise<UserProfile>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const authService = new AuthService();

const getServerSession = (): AuthSession | null => null;

const toStatus = (
  isRestoring: boolean,
  user: UserProfile | null,
): AuthStatus => {
  if (isRestoring) {
    return 'loading';
  }
  if (!user) {
    return 'signedOut';
  }
  return user.role === 'guest' ? 'guest' : 'user';
};

interface AuthProviderProps {
  children: ReactNode;
}

export const AuthProvider = ({ children }: AuthProviderProps) => {
  const session = useSyncExternalStore(
    authSessionStore.subscribe,
    authSessionStore.getSession,
    getServerSession,
  );
  const [isRestoring, setIsRestoring] = useState(true);
  const restoring = useRef<Promise<void> | null>(null);
  // Why the last restore settled without a "session" or "no session" answer.
  const restoreFailure = useRef<{ error: unknown } | null>(null);
  const startingGuest = useRef<Promise<UserProfile> | null>(null);

  const restore = useCallback(() => {
    restoreFailure.current = null;
    restoring.current = authService.restore().then(
      () => undefined,
      (error: unknown) => {
        restoreFailure.current = { error };
      },
    );
    return restoring.current;
  }, []);

  useEffect(() => {
    if (restoring.current) {
      return;
    }
    restore().finally(() => setIsRestoring(false));
  }, [restore]);

  const ensureSession = useCallback(async () => {
    if (restoreFailure.current && !authSessionStore.getSession()) {
      restore();
    }
    await restoring.current;
    const current = authSessionStore.getSession();
    if (current) {
      return current.user;
    }
    if (restoreFailure.current) {
      throw restoreFailure.current.error;
    }
    startingGuest.current ??= authService.startGuest().finally(() => {
      startingGuest.current = null;
    });
    return startingGuest.current;
  }, [restore]);

  const signInWithGoogle = useCallback(async (idToken: string) => {
    const profile = await authService.signInWithGoogle(idToken);
    // The person has a session again: a later sign-out leaves "no session".
    restoreFailure.current = null;
    return profile;
  }, []);

  const signOut = useCallback(() => authService.signOut(), []);

  const user = session?.user ?? null;
  const status = toStatus(isRestoring, user);

  const value = useMemo<AuthContextValue>(
    () => ({ status, user, ensureSession, signInWithGoogle, signOut }),
    [status, user, ensureSession, signInWithGoogle, signOut],
  );

  return <AuthContext value={value}>{children}</AuthContext>;
};

export const useAuth = (): AuthContextValue => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return context;
};
