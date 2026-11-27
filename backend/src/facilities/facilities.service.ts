import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { DomainAuditService } from '../audit/domain-audit.service';
import {
  DomainAuditAction,
  DomainAuditEntityType,
} from '../audit/entities/domain-audit-log.entity';
import { VillagesService } from '../villages/villages.service';
import { CreateCommunityFacilityDto } from './dto/create-community-facility.dto';
import {
  CommunityFacility,
  FacilityType,
} from './entities/community-facility.entity';

@Injectable()
export class FacilitiesService {
  constructor(
    @InjectRepository(CommunityFacility)
    private readonly repository: Repository<CommunityFacility>,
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
    dto: CreateCommunityFacilityDto,
    actorUserId: string,
  ): Promise<CommunityFacility> {
    await this.requireVillage(villageId);

    const hasLatitude = dto.latitude != null;
    const hasLongitude = dto.longitude != null;

    if (hasLatitude !== hasLongitude) {
      throw new BadRequestException(
        'Latitude and longitude must be supplied together',
      );
    }

    if (hasLatitude && hasLongitude) {
      const latitude = Number(dto.latitude);
      const longitude = Number(dto.longitude);

      if (
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        latitude < -90 ||
        latitude > 90 ||
        longitude < -180 ||
        longitude > 180
      ) {
        throw new BadRequestException('Coordinates outside permitted range');
      }
    }

    return this.dataSource.transaction(async (manager) => {
      const facility = await manager.save(
        CommunityFacility,
        manager.create(CommunityFacility, {
          villageId,
          nameAr: dto.nameAr,
          nameEn: dto.nameEn ?? null,
          facilityType: dto.facilityType,
          description: dto.description ?? null,
          latitude: dto.latitude ?? null,
          longitude: dto.longitude ?? null,
          sourceReference: dto.sourceReference ?? null,
        }),
      );
      await this.domainAudit.record(manager, {
        actorUserId,
        entityType: DomainAuditEntityType.CommunityFacility,
        entityId: facility.id,
        action: DomainAuditAction.Create,
        changes: {
          villageId,
          nameAr: facility.nameAr,
          nameEn: facility.nameEn,
          facilityType: facility.facilityType,
          sourceReference: facility.sourceReference,
        },
      });
      return facility;
    });
  }

  async findByVillage(
    villageId: string,
    type?: FacilityType,
  ): Promise<CommunityFacility[]> {
    await this.requireVillage(villageId);

    return this.repository.find({
      where: type ? { villageId, facilityType: type } : { villageId },
      order: { id: 'ASC' },
    });
  }
}
