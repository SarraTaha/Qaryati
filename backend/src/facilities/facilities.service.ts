import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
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

    const facility = this.repository.create({
      villageId,
      nameAr: dto.nameAr,
      nameEn: dto.nameEn ?? null,
      facilityType: dto.facilityType,
      description: dto.description ?? null,
      latitude: dto.latitude ?? null,
      longitude: dto.longitude ?? null,
      sourceReference: dto.sourceReference ?? null,
    });

    return this.repository.save(facility);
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
