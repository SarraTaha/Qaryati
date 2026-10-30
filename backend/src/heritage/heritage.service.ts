import { Injectable, NotFoundException } from '@nestjs/common';
import { VerificationStatus } from '../verification/verification-workflow';
import { InjectRepository } from '@nestjs/typeorm';
import { QueryFailedError, Repository } from 'typeorm';
import { VillagesService } from '../villages/villages.service';
import { CulturalHeritage } from './entities/heritage.entity';
import { CreateCulturalHeritageDto } from './dto/create-heritage.dto';

@Injectable()
export class HeritageService {
  constructor(
    @InjectRepository(CulturalHeritage)
    private readonly repository: Repository<CulturalHeritage>,
    private readonly villages: VillagesService,
  ) {}

  private async requireVillage(villageId: string): Promise<void> {
    if (!(await this.villages.existsById(villageId)))
      throw new NotFoundException('Village not found');
  }

  async create(
    villageId: string,
    dto: CreateCulturalHeritageDto,
  ): Promise<CulturalHeritage> {
    await this.requireVillage(villageId);

    try {
      return await this.repository.save(
        this.repository.create({
          villageId,
          title: dto.title ?? null,
          heritageType: dto.heritageType ?? null,
          description: dto.description ?? null,
          sourceReference: dto.sourceReference ?? null,
          sourceId: dto.sourceId ?? null,
        }),
      );
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        (error.driverError as { code?: string })?.code === '23503'
      ) {
        throw new NotFoundException(
          'Referenced source or village does not exist',
        );
      }
      throw error;
    }
  }

  async list(
    villageId: string,
    status?: VerificationStatus,
  ): Promise<CulturalHeritage[]> {
    await this.requireVillage(villageId);
    return this.repository.find({
      where: {
        villageId,
        ...(status !== undefined ? { verification: { status } } : {}),
      },
      order: { id: 'ASC' },
    });
  }
}
