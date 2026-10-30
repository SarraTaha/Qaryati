import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DomainAuditModule } from '../audit/domain-audit.module';
import { AuthModule } from '../auth/auth.module';
import { PopulationRecord } from '../population/population-record.entity';
import { PopulationConflictClaim } from './entities/population-conflict-claim.entity';
import { PopulationConflict } from './entities/population-conflict.entity';
import { PopulationConflictsController } from './population-conflicts.controller';
import { PopulationConflictsService } from './population-conflicts.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      PopulationConflict,
      PopulationConflictClaim,
      PopulationRecord,
    ]),
    AuthModule,
    DomainAuditModule,
  ],
  controllers: [PopulationConflictsController],
  providers: [PopulationConflictsService],
  exports: [PopulationConflictsService],
})
export class PopulationConflictsModule {}
