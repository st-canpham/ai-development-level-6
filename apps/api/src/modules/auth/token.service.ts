import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { UserRoleSchema } from '@travel/shared';
import { errors, jwtVerify, SignJWT } from 'jose';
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

const ALGORITHM = 'HS256';
const REFRESH_SECRET_BYTES = 32;

const toSeconds = (date: Date): number => Math.floor(date.getTime() / 1000);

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
    const issuedAt = toSeconds(this.clock());
    return new SignJWT({ role: principal.role, sid: principal.sessionId })
      .setProtectedHeader({ alg: ALGORITHM })
      .setSubject(principal.userId)
      .setIssuedAt(issuedAt)
      .setExpirationTime(issuedAt + this.config.accessTokenTtlSeconds)
      .sign(this.key);
  }

  /**
   * REQ-13-4: checks signature and expiry at clock(). Expired (`now >= exp`) gives
   * AUTH_TOKEN_EXPIRED; anything else that fails (bad signature, other key,
   * malformed, missing or wrong-typed claims) gives AUTH_TOKEN_INVALID.
   */
  async verifyAccessToken(token: string): Promise<AccessTokenCheck> {
    try {
      const { payload } = await jwtVerify(token, this.key, {
        algorithms: [ALGORITHM],
        currentDate: this.clock(),
      });
      const role = UserRoleSchema.safeParse(payload['role']);
      const sessionId = payload['sid'];
      if (
        typeof payload.sub !== 'string' ||
        !role.success ||
        typeof sessionId !== 'string'
      ) {
        return { ok: false, code: 'AUTH_TOKEN_INVALID' };
      }
      return {
        ok: true,
        principal: { userId: payload.sub, role: role.data, sessionId },
      };
    } catch (error) {
      return {
        ok: false,
        code:
          error instanceof errors.JWTExpired
            ? 'AUTH_TOKEN_EXPIRED'
            : 'AUTH_TOKEN_INVALID',
      };
    }
  }

  /** 32 random bytes as base64url (43 characters). */
  newRefreshSecret(): string {
    return Buffer.from(this.randomBytes(REFRESH_SECRET_BYTES)).toString(
      'base64url',
    );
  }

  /** sha256 of the secret, hex encoded: the only form that is stored. */
  hashRefreshSecret(secret: string): string {
    return createHash('sha256').update(secret).digest('hex');
  }
}
