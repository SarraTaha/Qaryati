import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { Governorate } from './entities/governorate.entity';
import { GovernoratesController } from './governorates.controller';
import { GovernoratesService } from './governorates.service';

@Module({
  imports: [TypeOrmModule.forFeature([Governorate]), AuthModule],
  controllers: [GovernoratesController],
  providers: [GovernoratesService],
  // Exported so VillagesModule can validate governorate references.
  exports: [GovernoratesService],
})
export class GovernoratesModule {}
