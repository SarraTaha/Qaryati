import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { VerificationStatus } from '../verification/verification-workflow';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, QueryFailedError, Repository } from 'typeorm';
import { DomainAuditService } from '../audit/domain-audit.service';
import {
  DomainAuditAction,
  DomainAuditEntityType,
} from '../audit/entities/domain-audit-log.entity';
import { VillagesService } from '../villages/villages.service';
import { Landmark } from './entities/landmarks.entity';
import { CreateLandmarkDto } from './dto/create-landmarks.dto';

@Injectable()
export class LandmarksService {
  constructor(
    @InjectRepository(Landmark)
    private readonly repository: Repository<Landmark>,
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
    dto: CreateLandmarkDto,
    actorUserId: string,
  ): Promise<Landmark> {
    await this.requireVillage(villageId);
    if ((dto.latitude == null) !== (dto.longitude == null))
      throw new BadRequestException(
        'Latitude and longitude must be supplied together',
      );
    if (
      dto.latitude != null &&
      (Number(dto.latitude) < -90 ||
        Number(dto.latitude) > 90 ||
        Number(dto.longitude) < -180 ||
        Number(dto.longitude) > 180)
    )
      throw new BadRequestException('Coordinates outside permitted range');
    try {
      return await this.dataSource.transaction(async (manager) => {
        const created = await manager.save(
          Landmark,
          manager.create(Landmark, {
            villageId,
            nameAr: dto.nameAr ?? null,
            nameEn: dto.nameEn ?? null,
            landmarkType: dto.landmarkType ?? null,
            description: dto.description ?? null,
            latitude: dto.latitude ?? null,
            longitude: dto.longitude ?? null,
            sourceReference: dto.sourceReference ?? null,
            sourceId: dto.sourceId ?? null,
          }),
        );
        await this.domainAudit.record(manager, {
          actorUserId,
          entityType: DomainAuditEntityType.Landmark,
          entityId: created.id,
          action: DomainAuditAction.Create,
          changes: {
            villageId,
            nameAr: created.nameAr,
            nameEn: created.nameEn,
            landmarkType: created.landmarkType,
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
  ): Promise<Landmark[]> {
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
