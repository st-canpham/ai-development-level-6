import { isAxiosError } from 'axios';
import type {
  GoogleSignInRequest,
  MeResponse,
  TokenPairResponse,
  UserProfile,
} from '@travel/shared';
import { ENDPOINT } from '@config/endpoint';
import { ApiService, refreshSession } from './api.service';
import { authSessionStore } from './auth-session.store';

/**
 * Session use cases of the web client. Auth rules (expiry, rotation, merge)
 * are decided by apps/api; this class only reacts to its status codes.
 */
export class AuthService {
  api = new ApiService();

  /** Restores the session from the refresh cookie; `null` when signed out. */
  async restore(): Promise<UserProfile | null> {
    try {
      const tokens = await refreshSession();
      return tokens.user;
    } catch (error) {
      if (isAxiosError(error) && error.response?.status === 401) {
        return null;
      }
      throw error;
    }
  }

  async startGuest(): Promise<UserProfile> {
    return this.storeTokens(
      await this.api.post<TokenPairResponse>([ENDPOINT.auth.guest]),
    );
  }

  /**
   * Sends the Google ID token; the guest access token, if any, goes along as
   * the Bearer header so the API moves the guest's data to the account.
   */
  async signInWithGoogle(idToken: string): Promise<UserProfile> {
    const body: GoogleSignInRequest = { idToken };
    return this.storeTokens(
      await this.api.post<TokenPairResponse>([ENDPOINT.auth.google], body),
    );
  }

  async signOut(): Promise<void> {
    try {
      await this.api.post<void>([ENDPOINT.auth.logout]);
    } finally {
      authSessionStore.clear();
    }
  }

  me(): Promise<MeResponse> {
    return this.api.get<MeResponse>([ENDPOINT.me.index]);
  }

  private storeTokens(tokens: TokenPairResponse): UserProfile {
    authSessionStore.set(tokens);
    return tokens.user;
  }
}
