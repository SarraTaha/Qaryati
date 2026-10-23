import {
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { QueryFailedError, Repository } from 'typeorm';
import { GovernoratesService } from '../governorates/governorates.service';
import { CreateVillageDto } from './dto/create-village.dto';
import { VillageResponseDto } from './dto/village-response.dto';
import { Village } from './entities/village.entity';
import { assertValidCoordinates } from './village-coordinates';

const PG_FOREIGN_KEY_VIOLATION = '23503';

@Injectable()
export class VillagesService {
  constructor(
    @InjectRepository(Village)
    private readonly villages: Repository<Village>,
    private readonly governorates: GovernoratesService,
  ) {}

  async create(dto: CreateVillageDto): Promise<VillageResponseDto> {
    const latitude = dto.latitude ?? null;
    const longitude = dto.longitude ?? null;
    assertValidCoordinates(latitude, longitude);
    await this.assertGovernorateExists(dto.governorateId);

    let saved: Village;
    try {
      saved = await this.villages.save(
        this.villages.create({
          nameAr: dto.nameAr,
          nameEn: dto.nameEn ?? null,
          governorateId: dto.governorateId,
          latitude,
          longitude,
          locationDescription: dto.locationDescription ?? null,
        }),
      );
    } catch (error) {
      // Covers the tiny window where the governorate disappears after the
      // check above. The database foreign key remains the final authority.
      if (this.isForeignKeyViolation(error)) {
        throw this.governorateNotFound(dto.governorateId);
      }
      throw error;
    }

    // Re-read so the response shows the database's canonical values
    // (for example numeric(9,6) turns "31.6204" into "31.620400").
    return this.findOne(saved.id);
  }

  /**
   * Returns every village ordered by id.
   * Pagination, search, filtering and sorting will extend this method later
   * (for example by accepting a query object) without changing the controller
   * wiring.
   */
  async findAll(): Promise<VillageResponseDto[]> {
    const rows = await this.villages.find({ order: { id: 'ASC' } });
    return rows.map((row) => VillageResponseDto.fromEntity(row));
  }

  async findOne(id: string): Promise<VillageResponseDto> {
    const row = await this.villages.findOneBy({ id });
    if (!row) {
      throw new NotFoundException(`Village with id ${id} was not found`);
    }
    return VillageResponseDto.fromEntity(row);
  }

  /**
   * Public method for other modules (population, agriculture, ...) to check a
   * village_id reference without importing this module's repository.
   */
  async existsById(id: string): Promise<boolean> {
    return this.villages.existsBy({ id });
  }

  private async assertGovernorateExists(governorateId: string): Promise<void> {
    if (!(await this.governorates.existsById(governorateId))) {
      throw this.governorateNotFound(governorateId);
    }
  }

  private governorateNotFound(
    governorateId: string,
  ): UnprocessableEntityException {
    return new UnprocessableEntityException(
      `Governorate with id ${governorateId} does not exist`,
    );
  }

  private isForeignKeyViolation(error: unknown): boolean {
    return (
      error instanceof QueryFailedError &&
      (error.driverError as { code?: string } | undefined)?.code ===
        PG_FOREIGN_KEY_VIOLATION
    );
  }
}
