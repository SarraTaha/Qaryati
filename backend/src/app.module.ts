import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { HealthModule } from './health/health.module';
import { environmentValidationSchema } from './config/environment.schema';
import { DatabaseModule } from './database/database.module';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './identity/users.module';
import { GovernoratesModule } from './governorates/governorates.module';
import { VillagesModule } from './villages/villages.module';
import { PopulationModule } from './population/population.module';
import { SourcesModule } from './sources/sources.module';
import { AgricultureModule } from './agriculture/agriculture.module';
import { HistoryModule } from './history/history.module';
import { HistoricalEventsModule } from './events/events.module';
import { LandmarksModule } from './landmarks/landmarks.module';
import { HeritageModule } from './heritage/heritage.module';
import { EconomyModule } from './economy/economy.module';
import { FacilitiesModule } from './facilities/facilities.module';
import { VillageRelationshipsModule } from './village-relationships/village-relationships.module';
import { GeocodingModule } from './integrations/geocoding/geocoding.module';
import { VerificationModule } from './verification/verification.module';
import { PopulationConflictsModule } from './conflicts/population-conflicts.module';
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      validationSchema: environmentValidationSchema,
    }),
    ThrottlerModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => [
        {
          name: 'default',
          ttl: configService.get<number>('THROTTLE_TTL_MS', 60_000),
          limit: configService.get<number>('THROTTLE_LIMIT', 100),
        },
      ],
    }),
    DatabaseModule,
    AuthModule,
    UsersModule,
    HealthModule,
    GovernoratesModule,
    VillagesModule,
    PopulationModule,
    SourcesModule,
    AgricultureModule,
    HistoryModule,
    HistoricalEventsModule,
    LandmarksModule,
    HeritageModule,
    EconomyModule,
    FacilitiesModule,
    VillageRelationshipsModule,
    GeocodingModule,
    VerificationModule,
    PopulationConflictsModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
