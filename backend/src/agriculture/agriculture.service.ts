import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { DomainAuditService } from '../audit/domain-audit.service';
import {
  DomainAuditAction,
  DomainAuditEntityType,
} from '../audit/entities/domain-audit-log.entity';
import { VillagesService } from '../villages/villages.service';
import { CreateAgriculturalProductDto } from './dto/create-agricultural-product.dto';
import { AgriculturalProduct } from './entities/agricultural-product.entity';

@Injectable()
export class AgricultureService {
  constructor(
    @InjectRepository(AgriculturalProduct)
    private readonly products: Repository<AgriculturalProduct>,
    private readonly villagesService: VillagesService,
    private readonly dataSource: DataSource,
    private readonly domainAudit: DomainAuditService,
  ) {}

  async create(
    villageId: string,
    dto: CreateAgriculturalProductDto,
    actorUserId: string,
  ): Promise<AgriculturalProduct> {
    await this.checkVillageExists(villageId);

    return this.dataSource.transaction(async (manager) => {
      const product = await manager.save(
        AgriculturalProduct,
        manager.create(AgriculturalProduct, {
          villageId,
          nameAr: dto.nameAr,
          nameEn: dto.nameEn ?? null,
          description: dto.description ?? null,
          sourceReference: dto.sourceReference ?? null,
        }),
      );
      await this.domainAudit.record(manager, {
        actorUserId,
        entityType: DomainAuditEntityType.AgriculturalProduct,
        entityId: product.id,
        action: DomainAuditAction.Create,
        changes: {
          villageId,
          nameAr: product.nameAr,
          nameEn: product.nameEn,
          sourceReference: product.sourceReference,
        },
      });
      return product;
    });
  }

  async findByVillage(villageId: string): Promise<AgriculturalProduct[]> {
    await this.checkVillageExists(villageId);

    return this.products.find({
      where: { villageId },
      order: { id: 'ASC' },
    });
  }

  private async checkVillageExists(villageId: string): Promise<void> {
    const exists = await this.villagesService.existsById(villageId);

    if (!exists) {
      throw new NotFoundException(`Village with id ${villageId} was not found`);
    }
  }
}
