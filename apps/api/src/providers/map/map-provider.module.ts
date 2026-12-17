import { Global, Module } from '@nestjs/common';
import { FakeMapProvider } from './fake-map.provider';
import { MAP_PROVIDER } from './map-provider.interface';

// The Google Maps adapter is added with the first feature that needs real data
// (issue #11); local dev and tests keep using FakeMapProvider.
@Global()
@Module({
  providers: [
    { provide: MAP_PROVIDER, useFactory: () => new FakeMapProvider() },
  ],
  exports: [MAP_PROVIDER],
})
export class MapProviderModule {}
