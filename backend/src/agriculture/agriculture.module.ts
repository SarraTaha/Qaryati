import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AuthModule } from '../auth/auth.module';
import { VillagesModule } from '../villages/villages.module';
import { DomainAuditModule } from '../audit/domain-audit.module';

import { AgriculturalProduct } from './entities/agricultural-product.entity';
import { AgricultureController } from './agriculture.controller';
import { AgricultureService } from './agriculture.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([AgriculturalProduct]),
    AuthModule,
    VillagesModule,
    DomainAuditModule,
  ],
  controllers: [AgricultureController],
  providers: [AgricultureService],
})
export class AgricultureModule {}
