import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { VillagesModule } from '../villages/villages.module';
import { VillageRelationship } from './entities/village-relationship.entity';
import { VillageRelationshipsController } from './village-relationships.controller';
import { VillageRelationshipsService } from './village-relationships.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([VillageRelationship]),
    AuthModule,
    VillagesModule,
  ],
  controllers: [VillageRelationshipsController],
  providers: [VillageRelationshipsService],
})
export class VillageRelationshipsModule {}
