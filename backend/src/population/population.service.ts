import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, QueryFailedError, Repository } from 'typeorm';
import { DomainAuditService } from '../audit/domain-audit.service';
import {
  DomainAuditAction,
  DomainAuditEntityType,
} from '../audit/entities/domain-audit-log.entity';
import { VillagesService } from '../villages/villages.service';
import { VerificationStatus } from '../verification/verification-workflow';
import { CreatePopulationRecordDto } from './dto/create-population-record.dto';
import { PopulationRecordResponseDto } from './dto/population-record-response.dto';
import { PopulationRecord } from './population-record.entity';
import { PopulationConflictsService } from '../conflicts/population-conflicts.service';

@Injectable()
export class PopulationService {
  constructor(
    @InjectRepository(PopulationRecord)
    private readonly records: Repository<PopulationRecord>,
    private readonly villagesService: VillagesService,
    private readonly dataSource: DataSource,
    private readonly domainAudit: DomainAuditService,
    private readonly conflicts: PopulationConflictsService,
  ) {}

  async create(
    villageId: string,
    dto: CreatePopulationRecordDto,
    actorUserId: string,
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
      const saved = await this.dataSource.transaction(async (manager) => {
        const record = manager.create(PopulationRecord, {
          villageId,
          referenceYear: dto.referenceYear,
          population: dto.population,
          sourceReference: dto.sourceReference,
          sourceId: dto.sourceId ?? null,
        });

        const created = await manager.save(PopulationRecord, record);

        await this.domainAudit.record(manager, {
          actorUserId,
          entityType: DomainAuditEntityType.PopulationRecord,
          entityId: created.id,
          action: DomainAuditAction.Create,
          changes: {
            villageId: created.villageId,
            referenceYear: created.referenceYear,
            population: created.population,
            sourceReference: created.sourceReference,
            sourceId: created.sourceId,
          },
        });

        await this.conflicts.detectWithinTransaction(
          manager,
          villageId,
          dto.referenceYear,
          actorUserId,
        );

        return created;
      });

      return PopulationRecordResponseDto.fromEntity(saved);
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        (error.driverError as { code?: string })?.code === '23505'
      ) {
        throw new ConflictException('Population record already exists');
      }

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

  async findByVillage(
    villageId: string,
    status?: VerificationStatus,
  ): Promise<PopulationRecordResponseDto[]> {
    await this.checkVillageExists(villageId);

    const records = await this.records.find({
      where: {
        villageId,
        ...(status !== undefined ? { verification: { status } } : {}),
      },
      order: {
        referenceYear: 'ASC',
        id: 'ASC',
      },
    });

    return records.map((record) =>
      PopulationRecordResponseDto.fromEntity(record),
    );
  }

  private async checkVillageExists(villageId: string): Promise<void> {
    const exists = await this.villagesService.existsById(villageId);

    if (!exists) {
      throw new NotFoundException(`Village with id ${villageId} was not found`);
    }
  }
}
