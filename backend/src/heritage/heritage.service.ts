import { Injectable, NotFoundException } from '@nestjs/common';
import { VerificationStatus } from '../verification/verification-workflow';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, QueryFailedError, Repository } from 'typeorm';
import { DomainAuditService } from '../audit/domain-audit.service';
import {
  DomainAuditAction,
  DomainAuditEntityType,
} from '../audit/entities/domain-audit-log.entity';
import { VillagesService } from '../villages/villages.service';
import { CulturalHeritage } from './entities/heritage.entity';
import { CreateCulturalHeritageDto } from './dto/create-heritage.dto';

@Injectable()
export class HeritageService {
  constructor(
    @InjectRepository(CulturalHeritage)
    private readonly repository: Repository<CulturalHeritage>,
    private readonly villages: VillagesService,
    private readonly dataSource: DataSource,
    private readonly domainAudit: DomainAuditService,
  ) {}

  private async requireVillage(villageId: string): Promise<void> {
    if (!(await this.villages.existsById(villageId)))
      throw new NotFoundException('Village not found');
  }

  async create(
    villageId: string,
    dto: CreateCulturalHeritageDto,
    actorUserId: string,
  ): Promise<CulturalHeritage> {
    await this.requireVillage(villageId);

    try {
      return await this.dataSource.transaction(async (manager) => {
        const created = await manager.save(
          CulturalHeritage,
          manager.create(CulturalHeritage, {
            villageId,
            title: dto.title ?? null,
            heritageType: dto.heritageType ?? null,
            description: dto.description ?? null,
            sourceReference: dto.sourceReference ?? null,
            sourceId: dto.sourceId ?? null,
          }),
        );
        await this.domainAudit.record(manager, {
          actorUserId,
          entityType: DomainAuditEntityType.Heritage,
          entityId: created.id,
          action: DomainAuditAction.Create,
          changes: {
            villageId,
            title: created.title,
            heritageType: created.heritageType,
            sourceId: created.sourceId,
          },
        });
        return created;
      });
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
