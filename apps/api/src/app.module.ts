import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_PIPE } from '@nestjs/core';
import { ZodValidationPipe } from 'nestjs-zod';
import { validateEnv } from './config/env.schema';
import { AuthModule } from './modules/auth/auth.module';
import { HealthModule } from './modules/health/health.module';
import { PlacesModule } from './modules/places/places.module';
import { TripsModule } from './modules/trips/trips.module';
import { ClockModule } from './providers/clock/clock.module';
import { DbModule } from './providers/db/db.module';
import { GoogleIdentityModule } from './providers/google-identity/google-identity.module';
import { MapProviderModule } from './providers/map/map-provider.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    ClockModule,
    DbModule,
    MapProviderModule,
    GoogleIdentityModule,
    HealthModule,
    AuthModule,
    PlacesModule,
    TripsModule,
  ],
  providers: [{ provide: APP_PIPE, useClass: ZodValidationPipe }],
})
export class AppModule {}
