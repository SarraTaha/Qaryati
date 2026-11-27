import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { DomainAuditModule } from '../audit/domain-audit.module';
import { GovernoratesModule } from '../governorates/governorates.module';
import { Village } from './entities/village.entity';
import { VillageAlternativeName } from './entities/village-alternative-name.entity';
import { VillagesController } from './villages.controller';
import { VillagesService } from './villages.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Village, VillageAlternativeName]),
    AuthModule,
    DomainAuditModule,
    GovernoratesModule,
  ],
  controllers: [VillagesController],
  providers: [VillagesService],
  // Exported so later modules (population, agriculture, ...) can verify that a
  // village exists without touching this module's repository directly.
  exports: [VillagesService],
})
export class VillagesModule {}
