import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { DomainAuditService } from '../audit/domain-audit.service';
import {
  DomainAuditAction,
  DomainAuditEntityType,
} from '../audit/entities/domain-audit-log.entity';
import { VillagesService } from '../villages/villages.service';
import { CreateEconomicActivityDto } from './dto/create-economic-activity.dto';
import { EconomicActivity } from './entities/economic-activity.entity';

@Injectable()
export class EconomyService {
  constructor(
    @InjectRepository(EconomicActivity)
    private readonly repository: Repository<EconomicActivity>,
    private readonly villagesService: VillagesService,
    private readonly dataSource: DataSource,
    private readonly domainAudit: DomainAuditService,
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
    actorUserId: string,
  ): Promise<EconomicActivity> {
    await this.requireVillage(villageId);

    return this.dataSource.transaction(async (manager) => {
      const activity = await manager.save(
        EconomicActivity,
        manager.create(EconomicActivity, {
          villageId,
          nameAr: dto.nameAr,
          nameEn: dto.nameEn ?? null,
          activityType: dto.activityType,
          description: dto.description ?? null,
          sourceReference: dto.sourceReference ?? null,
        }),
      );
      await this.domainAudit.record(manager, {
        actorUserId,
        entityType: DomainAuditEntityType.EconomicActivity,
        entityId: activity.id,
        action: DomainAuditAction.Create,
        changes: {
          villageId,
          nameAr: activity.nameAr,
          nameEn: activity.nameEn,
          activityType: activity.activityType,
          sourceReference: activity.sourceReference,
        },
      });
      return activity;
    });
  }

  async findByVillage(villageId: string): Promise<EconomicActivity[]> {
    await this.requireVillage(villageId);

    return this.repository.find({
      where: { villageId },
      order: { id: 'ASC' },
    });
  }
}
