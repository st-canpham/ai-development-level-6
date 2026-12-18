import type { TokenPairResponse, UserProfile } from '@travel/shared';

export interface AuthSession {
  accessToken: string;
  user: UserProfile;
}

type Listener = () => void;

/**
 * In-memory holder of the current access token and user. Never written to
 * localStorage, sessionStorage or a JS cookie: the refresh token lives only in
 * the API's HttpOnly cookie, so a reload restores the session with a refresh.
 */
class AuthSessionStore {
  private session: AuthSession | null = null;
  private readonly listeners = new Set<Listener>();

  getSession = (): AuthSession | null => this.session;

  getAccessToken = (): string | null => this.session?.accessToken ?? null;

  set(tokens: TokenPairResponse): void {
    this.session = { accessToken: tokens.accessToken, user: tokens.user };
    this.emit();
  }

  clear(): void {
    if (this.session === null) {
      return;
    }
    this.session = null;
    this.emit();
  }

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private emit(): void {
    this.listeners.forEach((listener) => listener());
  }
}

export const authSessionStore = new AuthSessionStore();
