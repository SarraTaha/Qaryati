import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { VillagesModule } from '../villages/villages.module';
import { HistoricalEvent } from './entities/events.entity';
import { HistoricalEventsService } from './events.service';
import { HistoricalEventsController } from './events.controller';
import { DomainAuditModule } from '../audit/domain-audit.module';
@Module({
  imports: [
    TypeOrmModule.forFeature([HistoricalEvent]),
    AuthModule,
    VillagesModule,
    DomainAuditModule,
  ],
  providers: [HistoricalEventsService],
  controllers: [HistoricalEventsController],
})
export class HistoricalEventsModule {}
