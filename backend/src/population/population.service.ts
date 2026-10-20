
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { QueryFailedError, Repository } from 'typeorm';
import { VillagesService } from '../villages/villages.service';
import { CreatePopulationRecordDto } from './dto/create-population-record.dto';
import { PopulationRecordResponseDto } from './dto/population-record-response.dto';
import { PopulationRecord } from './population-record.entity';

@Injectable()
export class PopulationService {
  constructor(
    @InjectRepository(PopulationRecord)
    private readonly records: Repository<PopulationRecord>,
    private readonly villagesService: VillagesService,
  ) {}

  async create(
    villageId: string,
    dto: CreatePopulationRecordDto,
  ): Promise<PopulationRecordResponseDto> {
    await this.checkVillageExists(villageId);

    const existingRecord = await this.records.findOneBy({
      villageId,
      referenceYear: dto.referenceYear,
      sourceReference: dto.sourceReference,
    });

    if (existingRecord) {
      throw new ConflictException(
        'Population record for this village, year, and source already exists',
      );
    }

    try {
      const record = this.records.create({
        villageId,
        referenceYear: dto.referenceYear,
        population: dto.population,
        sourceReference: dto.sourceReference,
      });

      const saved = await this.records.save(record);
      return PopulationRecordResponseDto.fromEntity(saved);
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        (error.driverError as { code?: string })?.code === '23505'
      ) {
        throw new ConflictException(
          'Population record already exists',
        );
      }

      throw error;
    }
  }

  async findByVillage(
    villageId: string,
  ): Promise<PopulationRecordResponseDto[]> {
    await this.checkVillageExists(villageId);

    const records = await this.records.find({
      where: { villageId },
      order: {
        referenceYear: 'ASC',
        id: 'ASC',
      },
    });

    return records.map((record) =>
      PopulationRecordResponseDto.fromEntity(record),
    );
  }

  private async checkVillageExists(
    villageId: string,
  ): Promise<void> {
    const exists = await this.villagesService.existsById(villageId);

    if (!exists) {
      throw new NotFoundException(
        `Village with id ${villageId} was not found`,
      );
    }
  }
}
