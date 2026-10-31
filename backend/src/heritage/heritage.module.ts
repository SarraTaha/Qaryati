import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { VillagesModule } from '../villages/villages.module';
import { CulturalHeritage } from './entities/heritage.entity';
import { HeritageService } from './heritage.service';
import { HeritageController } from './heritage.controller';
import { DomainAuditModule } from '../audit/domain-audit.module';
@Module({
  imports: [
    TypeOrmModule.forFeature([CulturalHeritage]),
    AuthModule,
    VillagesModule,
    DomainAuditModule,
  ],
  providers: [HeritageService],
  controllers: [HeritageController],
})
export class HeritageModule {}
