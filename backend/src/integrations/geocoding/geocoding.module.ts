import { Module } from '@nestjs/common';
import { GeocodingController } from './geocoding.controller';
import { GEOCODING_PROVIDER } from './geocoding-provider.interface';
import { GeocodingService } from './geocoding.service';
import { NominatimAdapter } from './nominatim.adapter';

@Module({
  controllers: [GeocodingController],
  providers: [
    GeocodingService,
    {
      provide: GEOCODING_PROVIDER,
      useClass: NominatimAdapter,
    },
  ],
})
export class GeocodingModule {}
