import { Inject, Injectable } from '@nestjs/common';
import { notImplemented } from '../../common/not-implemented';
import { CLOCK, type Clock } from '../../providers/clock/clock.interface';
import {
  AUTH_CONFIG,
  AUTH_JWT_KEY,
  RANDOM_BYTES,
  type AccessTokenCheck,
  type AuthConfig,
  type AuthPrincipal,
  type RandomBytes,
} from './auth.interface';

/** Access tokens (JWT HS256 with `jose`) and refresh secrets. */
@Injectable()
export class TokenService {
  constructor(
    @Inject(AUTH_JWT_KEY) private readonly key: Uint8Array,
    @Inject(AUTH_CONFIG) private readonly config: AuthConfig,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(RANDOM_BYTES) private readonly randomBytes: RandomBytes,
  ) {}

  /**
   * Signs `{ sub: userId, role, sid: sessionId }` with `iat` = clock() and
   * `exp` = iat + accessTokenTtlSeconds.
   */
  signAccessToken(principal: AuthPrincipal): Promise<string> {
    return Promise.resolve(
      notImplemented(principal, this.key, this.config, this.clock),
    );
  }

  /**
   * PBI-4: checks signature and expiry at clock(). Expired (`now >= exp`) gives
   * AUTH_TOKEN_EXPIRED; anything else that fails (bad signature, other key,
   * malformed, missing or wrong-typed claims) gives AUTH_TOKEN_INVALID.
   */
  verifyAccessToken(token: string): Promise<AccessTokenCheck> {
    return Promise.resolve(notImplemented(token));
  }

  /** 32 random bytes as base64url (43 characters). */
  newRefreshSecret(): string {
    return notImplemented(this.randomBytes);
  }

  /** sha256 of the secret, hex encoded: the only form that is stored. */
  hashRefreshSecret(secret: string): string {
    return notImplemented(secret);
  }
}
