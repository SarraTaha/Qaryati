import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { VillagesModule } from '../villages/villages.module';
import { Landmark } from './entities/landmarks.entity';
import { LandmarksService } from './landmarks.service';
import { LandmarksController } from './landmarks.controller';
@Module({
  imports: [TypeOrmModule.forFeature([Landmark]), AuthModule, VillagesModule],
  providers: [LandmarksService],
  controllers: [LandmarksController],
})
export class LandmarksModule {}
