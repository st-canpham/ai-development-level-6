import { randomBytes } from 'node:crypto';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { DbConnection } from '@travel/db';
import type { Env } from '../../config/env.schema';
import { DB_CONNECTION } from '../../providers/db/db.module';
import { TripsDataModule } from '../trips/trips-data.module';
import { TripsTransfer } from '../trips/trips.transfer';
import {
  AccessTokenGuard,
  OptionalAccessTokenGuard,
} from './access-token.guard';
import { AuthController } from './auth.controller';
import {
  AUTH_CONFIG,
  AUTH_JWT_KEY,
  RANDOM_BYTES,
  type AuthConfig,
  type RandomBytes,
} from './auth.interface';
import { AuthService } from './auth.service';
import { MeController } from './me.controller';
import { DrizzleSessionRepository } from './repositories/drizzle-session.repository';
import { DrizzleUserRepository } from './repositories/drizzle-user.repository';
import {
  OWNED_RESOURCE_TRANSFERS,
  type OwnedResourceTransfer,
} from './repositories/owned-resource-transfer.interface';
import { SESSION_REPOSITORY } from './repositories/session.repository.interface';
import { USER_REPOSITORY } from './repositories/user.repository.interface';
import { TokenService } from './token.service';

const JWT_KEY_BYTES = 32;

@Module({
  // TripsDataModule imports no auth code, so there is no module cycle.
  imports: [TripsDataModule],
  controllers: [AuthController, MeController],
  providers: [
    AuthService,
    TokenService,
    AccessTokenGuard,
    OptionalAccessTokenGuard,
    {
      provide: AUTH_CONFIG,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): AuthConfig => ({
        accessTokenTtlSeconds: config.get('ACCESS_TOKEN_TTL_SECONDS', {
          infer: true,
        }),
        refreshTokenTtlDays: config.get('REFRESH_TOKEN_TTL_DAYS', {
          infer: true,
        }),
        secureCookie: config.get('NODE_ENV', { infer: true }) !== 'development',
      }),
    },
    {
      // Env validation requires AUTH_JWT_SECRET in production; elsewhere a
      // random key per start is enough.
      provide: AUTH_JWT_KEY,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): Uint8Array => {
        const secret = config.get('AUTH_JWT_SECRET', { infer: true });
        return secret === undefined
          ? randomBytes(JWT_KEY_BYTES)
          : new TextEncoder().encode(secret);
      },
    },
    {
      provide: RANDOM_BYTES,
      useValue: ((size) => randomBytes(size)) satisfies RandomBytes,
    },
    {
      provide: USER_REPOSITORY,
      inject: [DB_CONNECTION],
      useFactory: (connection: DbConnection) =>
        new DrizzleUserRepository(connection.db),
    },
    {
      provide: SESSION_REPOSITORY,
      inject: [DB_CONNECTION],
      useFactory: (connection: DbConnection) =>
        new DrizzleSessionRepository(connection.db),
    },
    // Owned data registers its transfer here.
    {
      provide: OWNED_RESOURCE_TRANSFERS,
      inject: [TripsTransfer],
      useFactory: (
        tripsTransfer: TripsTransfer,
      ): readonly OwnedResourceTransfer[] => [tripsTransfer],
    },
  ],
  exports: [TokenService, AccessTokenGuard, OptionalAccessTokenGuard],
})
export class AuthModule {}
