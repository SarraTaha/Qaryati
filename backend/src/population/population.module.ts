import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { DomainAuditModule } from '../audit/domain-audit.module';
import { AuthModule } from '../auth/auth.module';
import { VillagesModule } from '../villages/villages.module';
import { PopulationConflictsModule } from '../conflicts/population-conflicts.module';

import { PopulationRecord } from './population-record.entity';
import { PopulationController } from './population.controller';
import { PopulationService } from './population.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([PopulationRecord]),
    AuthModule,
    DomainAuditModule,
    VillagesModule,
    PopulationConflictsModule,
  ],
  controllers: [PopulationController],
  providers: [PopulationService],
})
export class PopulationModule {}
