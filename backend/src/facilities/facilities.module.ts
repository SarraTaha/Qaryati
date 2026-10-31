import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { VillagesModule } from '../villages/villages.module';
import { DomainAuditModule } from '../audit/domain-audit.module';
import { CommunityFacility } from './entities/community-facility.entity';
import { FacilitiesController } from './facilities.controller';
import { FacilitiesService } from './facilities.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([CommunityFacility]),
    AuthModule,
    VillagesModule,
    DomainAuditModule,
  ],
  controllers: [FacilitiesController],
  providers: [FacilitiesService],
})
export class FacilitiesModule {}
