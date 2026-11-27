import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, QueryFailedError, Repository } from 'typeorm';
import { GovernoratesService } from '../governorates/governorates.service';
import { DomainAuditService } from '../audit/domain-audit.service';
import {
  DomainAuditAction,
  DomainAuditEntityType,
} from '../audit/entities/domain-audit-log.entity';
import { CreateVillageAlternativeNameDto } from './dto/create-village-alternative-name.dto';
import { CreateVillageDto } from './dto/create-village.dto';
import { VillageQueryDto, VillageSortBy } from './dto/village-query.dto';
import { UpdateVillageDto } from './dto/update-village.dto';
import { VillageAlternativeNameResponseDto } from './dto/village-alternative-name-response.dto';
import { VillageResponseDto } from './dto/village-response.dto';
import { VillageAlternativeName } from './entities/village-alternative-name.entity';
import { Village } from './entities/village.entity';
import { assertValidCoordinates } from './village-coordinates';

const PG_FOREIGN_KEY_VIOLATION = '23503';
const PG_UNIQUE_VIOLATION = '23505';

const VILLAGE_SORT_COLUMNS: Record<VillageSortBy, string> = {
  [VillageSortBy.NameAr]: 'village.name_ar',
  [VillageSortBy.NameEn]: 'village.name_en',
  [VillageSortBy.CreatedAt]: 'village.created_at',
};

export interface PaginatedVillages {
  items: VillageResponseDto[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

@Injectable()
export class VillagesService {
  constructor(
    @InjectRepository(Village)
    private readonly villages: Repository<Village>,
    private readonly governorates: GovernoratesService,
    @InjectRepository(VillageAlternativeName)
    private readonly alternativeNames: Repository<VillageAlternativeName>,
    private readonly dataSource: DataSource,
    private readonly domainAudit: DomainAuditService,
  ) {}

  async create(
    dto: CreateVillageDto,
    actorUserId: string,
  ): Promise<VillageResponseDto> {
    const latitude = dto.latitude ?? null;
    const longitude = dto.longitude ?? null;

    assertValidCoordinates(latitude, longitude);
    await this.assertGovernorateExists(dto.governorateId);

    let saved: Village;

    try {
      saved = await this.dataSource.transaction(async (manager) => {
        const village = manager.create(Village, {
          nameAr: dto.nameAr,
          nameEn: dto.nameEn ?? null,
          nameOrigin: null,
          governorateId: dto.governorateId,
          latitude,
          longitude,
          locationDescription: dto.locationDescription ?? null,
        });

        const created = await manager.save(Village, village);

        await this.domainAudit.record(manager, {
          actorUserId,
          entityType: DomainAuditEntityType.Village,
          entityId: created.id,
          action: DomainAuditAction.Create,
          changes: {
            nameAr: created.nameAr,
            nameEn: created.nameEn,
            governorateId: created.governorateId,
            latitude: created.latitude,
            longitude: created.longitude,
            locationDescription: created.locationDescription,
          },
        });

        return created;
      });
    } catch (error) {
      if (this.isForeignKeyViolation(error)) {
        throw this.governorateNotFound(dto.governorateId);
      }
      throw error;
    }

    return this.findOne(saved.id);
  }
  /**
   * Search villages, filter by governorate and return a paginated list.
   * Search uses UNION to combine canonical and alternative name matches
   * without duplicate villages, supported by PostgreSQL trigram indexes.
   */
  async findAll(query: VillageQueryDto): Promise<PaginatedVillages> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const sortBy = query.sortBy ?? VillageSortBy.NameAr;
    const sortOrder = query.sortOrder ?? 'ASC';

    // Use the optimized SQL path for search and preserve
    // the established TypeORM path for listings without search.
    if (query.search) {
      return this.findAllSearchOptimized(query, page, limit, sortBy, sortOrder);
    }

    const qb = this.villages.createQueryBuilder('village');

    if (query.governorateId !== undefined) {
      qb.andWhere('village.governorate_id = :governorateId', {
        governorateId: query.governorateId,
      });
    }

    const total = await qb.getCount();

    // Column names come only from our fixed whitelist, never user SQL.
    const sortColumn = VILLAGE_SORT_COLUMNS[sortBy];

    const rows = await qb
      .orderBy(sortColumn, sortOrder)
      .addOrderBy('village.id', 'ASC')
      .skip((page - 1) * limit)
      .take(limit)
      .getMany();

    return {
      items: rows.map((row) => VillageResponseDto.fromEntity(row)),
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    };
  }

  /**
   * Reuse the filtered search set for both the exact total and the page.
   * A LEFT JOIN guarantees the total is still available for empty pages.
   * Only the isolated search path uses raw SQL; names and ordering are fixed
   * identifiers, and all user values are bound parameters.
   */
  private async findAllSearchOptimized(
    query: VillageQueryDto,
    page: number,
    limit: number,
    sortBy: VillageSortBy,
    sortOrder: 'ASC' | 'DESC',
  ): Promise<PaginatedVillages> {
    const sortColumns: Record<VillageSortBy, string> = {
      [VillageSortBy.NameAr]: 'name_ar',
      [VillageSortBy.NameEn]: 'name_en',
      [VillageSortBy.CreatedAt]: 'created_at',
    };
    const sortColumn = sortColumns[sortBy];
    const escapedSearch = query.search!.replace(/[\\%_]/g, '\\$&');
    const params: (string | number)[] = [`%${escapedSearch}%`];
    const governorateFilter =
      query.governorateId === undefined
        ? ''
        : `AND v.governorate_id = $${params.push(query.governorateId)}`;
    const limitParam = `$${params.push(limit)}`;
    const offsetParam = `$${params.push((page - 1) * limit)}`;

    interface SearchRow {
      total_count: string;
      id: string | null;
      name_ar: string | null;
      name_en: string | null;
      name_origin: string | null;
      governorate_id: string | null;
      latitude: string | null;
      longitude: string | null;
      location_description: string | null;
      created_at: Date | null;
      updated_at: Date | null;
    }

    const rows: SearchRow[] = await this.dataSource.query(
      `WITH matched AS MATERIALIZED (
         SELECT v.id, v.name_ar, v.name_en, v.name_origin,
                v.governorate_id, v.latitude, v.longitude,
                v.location_description, v.created_at, v.updated_at
         FROM villages v
        WHERE (
          v.name_ar ILIKE $1 ESCAPE '\\'
          OR v.name_en ILIKE $1 ESCAPE '\\'
        ) ${governorateFilter}

        UNION

        SELECT v.id, v.name_ar, v.name_en, v.name_origin,
              v.governorate_id, v.latitude, v.longitude,
              v.location_description, v.created_at, v.updated_at
        FROM village_alternative_names a
        JOIN villages v ON v.id = a.village_id
        WHERE a.name ILIKE $1 ESCAPE '\\'
        ${governorateFilter}
       ), totals AS (SELECT COUNT(*) AS total_count FROM matched)
       SELECT totals.total_count, page_rows.*
       FROM totals
       LEFT JOIN LATERAL (
         SELECT * FROM matched
         ORDER BY ${sortColumn} ${sortOrder}, id ASC
         LIMIT ${limitParam} OFFSET ${offsetParam}
       ) page_rows ON TRUE`,
      params,
    );

    const total = Number(rows[0]?.total_count ?? 0);
    const items = rows
      .filter((row) => row.id !== null)
      .map((row) => {
        const dto = new VillageResponseDto();
        dto.id = row.id!;
        dto.nameAr = row.name_ar!;
        dto.nameEn = row.name_en;
        dto.nameOrigin = row.name_origin;
        dto.governorateId = row.governorate_id!;
        dto.latitude = row.latitude;
        dto.longitude = row.longitude;
        dto.locationDescription = row.location_description;
        dto.createdAt = row.created_at!;
        dto.updatedAt = row.updated_at!;
        return dto;
      });

    return { items, page, limit, total, totalPages: Math.ceil(total / limit) };
  }

  async findOne(id: string): Promise<VillageResponseDto> {
    const row = await this.villages.findOneBy({ id });

    if (!row) {
      throw new NotFoundException(`Village with id ${id} was not found`);
    }

    return VillageResponseDto.fromEntity(row);
  }

  /**
   * Updates only the fields explicitly provided by the caller.
   * Existing values remain unchanged when fields are omitted.
   */
  async update(
    id: string,
    dto: UpdateVillageDto,
    actorUserId: string,
  ): Promise<VillageResponseDto> {
    try {
      await this.dataSource.transaction(async (manager) => {
        const village = await manager.findOne(Village, {
          where: { id },
          lock: { mode: 'pessimistic_write' },
        });

        if (!village) {
          throw new NotFoundException(`Village with id ${id} was not found`);
        }

        const before = {
          nameAr: village.nameAr,
          nameEn: village.nameEn,
          nameOrigin: village.nameOrigin,
          locationDescription: village.locationDescription,
          governorateId: village.governorateId,
          latitude: village.latitude,
          longitude: village.longitude,
        };

        if (dto.nameAr !== undefined) village.nameAr = dto.nameAr;
        if (dto.nameEn !== undefined) village.nameEn = dto.nameEn;
        if (dto.nameOrigin !== undefined) village.nameOrigin = dto.nameOrigin;
        if (dto.locationDescription !== undefined) {
          village.locationDescription = dto.locationDescription;
        }

        if (dto.governorateId !== undefined) {
          await this.assertGovernorateExists(dto.governorateId);
          village.governorateId = dto.governorateId;
        }

        const latitudeProvided = dto.latitude !== undefined;
        const longitudeProvided = dto.longitude !== undefined;

        if (latitudeProvided !== longitudeProvided) {
          throw new BadRequestException(
            'latitude and longitude must be provided together',
          );
        }

        if (latitudeProvided && longitudeProvided) {
          assertValidCoordinates(dto.latitude, dto.longitude);
          village.latitude = dto.latitude ?? null;
          village.longitude = dto.longitude ?? null;
        }

        const after = {
          nameAr: village.nameAr,
          nameEn: village.nameEn,
          nameOrigin: village.nameOrigin,
          locationDescription: village.locationDescription,
          governorateId: village.governorateId,
          latitude: village.latitude,
          longitude: village.longitude,
        };

        await manager.save(Village, village);

        await this.domainAudit.record(manager, {
          actorUserId,
          entityType: DomainAuditEntityType.Village,
          entityId: id,
          action: DomainAuditAction.Update,
          changes: { before, after },
        });
      });
    } catch (error) {
      if (
        dto.governorateId !== undefined &&
        this.isForeignKeyViolation(error)
      ) {
        throw this.governorateNotFound(dto.governorateId);
      }
      throw error;
    }

    return this.findOne(id);
  }
  /**
   * Adds an alternative, historical, former or transliterated village name.
   */
  async addAlternativeName(
    villageId: string,
    dto: CreateVillageAlternativeNameDto,
  ): Promise<VillageAlternativeNameResponseDto> {
    await this.assertVillageExists(villageId);

    const alternativeName = this.alternativeNames.create({
      villageId,
      name: dto.name.trim(),
      nameType: dto.nameType,
      languageCode: dto.languageCode ?? null,
      sourceReference: dto.sourceReference ?? null,
    });

    let saved: VillageAlternativeName;

    try {
      saved = await this.alternativeNames.save(alternativeName);
    } catch (error) {
      if (this.isUniqueViolation(error)) {
        throw new ConflictException(
          'An alternative name with the same name, type and language already exists for this village',
        );
      }

      if (this.isForeignKeyViolation(error)) {
        throw new NotFoundException(
          `Village with id ${villageId} was not found`,
        );
      }

      throw error;
    }

    return VillageAlternativeNameResponseDto.fromEntity(saved);
  }

  /**
   * Returns village alternative names with deterministic ordering.
   */
  async findAlternativeNames(
    villageId: string,
  ): Promise<VillageAlternativeNameResponseDto[]> {
    await this.assertVillageExists(villageId);

    const rows = await this.alternativeNames.find({
      where: { villageId },
      order: {
        nameType: 'ASC',
        name: 'ASC',
        id: 'ASC',
      },
    });

    return rows.map((row) => VillageAlternativeNameResponseDto.fromEntity(row));
  }

  /**
   * Used by population, agriculture and other modules to check
   * whether a village exists.
   */
  async existsById(id: string): Promise<boolean> {
    return this.villages.existsBy({ id });
  }

  private async assertVillageExists(id: string): Promise<void> {
    if (!(await this.existsById(id))) {
      throw new NotFoundException(`Village with id ${id} was not found`);
    }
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

  private isUniqueViolation(error: unknown): boolean {
    return (
      error instanceof QueryFailedError &&
      (error.driverError as { code?: string } | undefined)?.code ===
        PG_UNIQUE_VIOLATION
    );
  }
}
