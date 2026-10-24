import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { VillagesService } from '../villages/villages.service';
import { CreateEconomicActivityDto } from './dto/create-economic-activity.dto';
import { EconomicActivity } from './entities/economic-activity.entity';

@Injectable()
export class EconomyService {
  constructor(
    @InjectRepository(EconomicActivity)
    private readonly repository: Repository<EconomicActivity>,
    private readonly villagesService: VillagesService,
  ) {}

  private async requireVillage(villageId: string): Promise<void> {
    const exists = await this.villagesService.existsById(villageId);

    if (!exists) {
      throw new NotFoundException('Village not found');
    }
  }

  async create(
    villageId: string,
    dto: CreateEconomicActivityDto,
  ): Promise<EconomicActivity> {
    await this.requireVillage(villageId);

    const activity = this.repository.create({
      villageId,
      nameAr: dto.nameAr,
      nameEn: dto.nameEn ?? null,
      activityType: dto.activityType,
      description: dto.description ?? null,
      sourceReference: dto.sourceReference ?? null,
    });

    return this.repository.save(activity);
  }

  async findByVillage(villageId: string): Promise<EconomicActivity[]> {
    await this.requireVillage(villageId);

    return this.repository.find({
      where: { villageId },
      order: { id: 'ASC' },
    });
  }
}
