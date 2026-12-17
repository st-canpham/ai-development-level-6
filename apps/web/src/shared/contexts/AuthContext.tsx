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
  /** The current user, or a new guest session when there is none. */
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
  const restoring = useRef<Promise<unknown> | null>(null);
  const startingGuest = useRef<Promise<UserProfile> | null>(null);

  useEffect(() => {
    restoring.current ??= authService
      .restore()
      .catch(() => null)
      .finally(() => setIsRestoring(false));
  }, []);

  const ensureSession = useCallback(async () => {
    await restoring.current;
    const current = authSessionStore.getSession();
    if (current) {
      return current.user;
    }
    startingGuest.current ??= authService.startGuest().finally(() => {
      startingGuest.current = null;
    });
    return startingGuest.current;
  }, []);

  const signInWithGoogle = useCallback(
    (idToken: string) => authService.signInWithGoogle(idToken),
    [],
  );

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
