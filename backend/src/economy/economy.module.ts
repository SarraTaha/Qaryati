import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { VillagesModule } from '../villages/villages.module';
import { DomainAuditModule } from '../audit/domain-audit.module';
import { EconomicActivity } from './entities/economic-activity.entity';
import { EconomyController } from './economy.controller';
import { EconomyService } from './economy.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([EconomicActivity]),
    AuthModule,
    VillagesModule,
    DomainAuditModule,
  ],
  controllers: [EconomyController],
  providers: [EconomyService],
})
export class EconomyModule {}
