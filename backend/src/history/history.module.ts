import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { VillagesModule } from '../villages/villages.module';
import { VillageHistory } from './entities/village-history.entity';
import { HistoryController } from './history.controller';
import { HistoryService } from './history.service';
import { DomainAuditModule } from '../audit/domain-audit.module';
@Module({
  imports: [
    TypeOrmModule.forFeature([VillageHistory]),
    AuthModule,
    VillagesModule,
    DomainAuditModule,
  ],
  controllers: [HistoryController],
  providers: [HistoryService],
})
export class HistoryModule {}
