import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.schema';
import { FakeMapProvider } from './fake-map.provider';
import { FAKE_CITIES, FAKE_PLACES } from './fake-places';
import { MAP_PROVIDER, type MapProvider } from './map-provider.interface';
import { VietmapMapProvider } from './vietmap-map.provider';

/** The two env values that pick the map provider. */
export interface MapProviderSettings {
  /** `MAP_PROVIDER`. */
  provider: Env['MAP_PROVIDER'];
  /** `VIETMAP_API_KEY`: needed when the provider is `vietmap`. */
  vietmapApiKey: string | undefined;
}

/**
 * Picks the map provider (REQ-11-6): the fake one with its seed places, or the
 * VietMap adapter with the services key.
 */
export const createMapProvider = (
  settings: MapProviderSettings,
): MapProvider => {
  if (settings.provider === 'fake') {
    return new FakeMapProvider(FAKE_PLACES, FAKE_CITIES);
  }
  // validateEnv refuses this at start-up; kept so the adapter never gets an
  // empty or blank key from another caller.
  if (
    settings.vietmapApiKey === undefined ||
    settings.vietmapApiKey.trim() === ''
  ) {
    throw new Error('VIETMAP_API_KEY is required when MAP_PROVIDER=vietmap');
  }
  return new VietmapMapProvider(settings.vietmapApiKey);
};

// MAP_PROVIDER=vietmap is the only switch to the real VietMap services; the
// default `fake` keeps local dev, tests and browser e2e away from the quota.
@Global()
@Module({
  providers: [
    {
      provide: MAP_PROVIDER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): MapProvider =>
        createMapProvider({
          provider: config.get('MAP_PROVIDER', { infer: true }),
          vietmapApiKey: config.get('VIETMAP_API_KEY', { infer: true }),
        }),
    },
  ],
  exports: [MAP_PROVIDER],
})
export class MapProviderModule {}
