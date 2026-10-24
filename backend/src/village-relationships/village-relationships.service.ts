import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { QueryFailedError, Repository } from 'typeorm';
import { VillagesService } from '../villages/villages.service';
import { CreateVillageRelationshipDto } from './dto/create-village-relationship.dto';
import { VillageRelationshipResponseDto } from './dto/village-relationship-response.dto';
import {
  VillageRelationship,
  VillageRelationshipType,
} from './entities/village-relationship.entity';

const PG_UNIQUE_VIOLATION = '23505';
const PG_FOREIGN_KEY_VIOLATION = '23503';
const PG_CHECK_VIOLATION = '23514';
const MAX_BIGINT = 9223372036854775807n;

interface RelationshipRow {
  id: string;
  village_id: string;
  related_village_id: string | null;
  related_place_name: string | null;
  relationship_type: VillageRelationshipType;
  created_at: Date;
}

@Injectable()
export class VillageRelationshipsService {
  constructor(
    @InjectRepository(VillageRelationship)
    private readonly relationships: Repository<VillageRelationship>,
    private readonly villagesService: VillagesService,
  ) {}

  async create(
    villageId: string,
    dto: CreateVillageRelationshipDto,
  ): Promise<VillageRelationshipResponseDto> {
    await this.assertVillageExists(villageId);

    const relatedVillageId = dto.relatedVillageId ?? null;
    const relatedPlaceName = dto.relatedPlaceName?.trim() ?? null;

    // Exactly one relationship target is required.
    const hasVillageId = relatedVillageId !== null;
    const hasPlaceName = relatedPlaceName !== null;

    if (hasVillageId === hasPlaceName) {
      throw new BadRequestException(
        'Provide exactly one of relatedVillageId or relatedPlaceName',
      );
    }

    if (
      !Object.values(VillageRelationshipType).includes(dto.relationshipType)
    ) {
      throw new BadRequestException('Invalid relationship type');
    }

    if (relatedVillageId !== null) {
      if (!this.isValidBigIntId(relatedVillageId)) {
        throw new BadRequestException(
          'relatedVillageId must be a valid positive BIGINT string',
        );
      }

      if (relatedVillageId === villageId) {
        throw new BadRequestException(
          'A village cannot have a relationship with itself',
        );
      }

      await this.assertVillageExists(relatedVillageId);
    }

    if (relatedPlaceName !== null) {
      if (relatedPlaceName.length === 0 || relatedPlaceName.length > 200) {
        throw new BadRequestException(
          'relatedPlaceName must contain 1 to 200 characters',
        );
      }
    }

    const relationship = this.relationships.create({
      villageId,
      relatedVillageId,
      relatedPlaceName,
      relationshipType: dto.relationshipType,
    });

    try {
      const saved = await this.relationships.save(relationship);

      return VillageRelationshipResponseDto.fromEntity(saved);
    } catch (error) {
      if (this.hasPgCode(error, PG_UNIQUE_VIOLATION)) {
        throw new ConflictException('This village relationship already exists');
      }

      if (this.hasPgCode(error, PG_FOREIGN_KEY_VIOLATION)) {
        throw new NotFoundException(
          'One of the referenced villages no longer exists',
        );
      }

      if (this.hasPgCode(error, PG_CHECK_VIOLATION)) {
        throw new BadRequestException('Invalid village relationship data');
      }

      throw error;
    }
  }

  /**
   * Demonstrates a justified native PostgreSQL data-access query.
   *
   * Uses $1 parameter binding to prevent SQL injection.
   * Query reads relationship rows without loading Village entities.
   */
  async findAll(villageId: string): Promise<VillageRelationshipResponseDto[]> {
    await this.assertVillageExists(villageId);

    const rows = await this.relationships.manager.query<RelationshipRow[]>(
      `
        SELECT
          id,
          village_id,
          related_village_id,
          related_place_name,
          relationship_type,
          created_at
        FROM village_geographic_relationships
        WHERE village_id = $1
        ORDER BY relationship_type ASC, id ASC
      `,
      [villageId],
    );

    return rows.map((row) => ({
      id: row.id,
      villageId: row.village_id,
      relatedVillageId: row.related_village_id,
      relatedPlaceName: row.related_place_name,
      relationshipType: row.relationship_type,
      createdAt: row.created_at,
    }));
  }

  private async assertVillageExists(id: string): Promise<void> {
    const exists = await this.villagesService.existsById(id);

    if (!exists) {
      throw new NotFoundException(`Village with id ${id} was not found`);
    }
  }

  private isValidBigIntId(value: string): boolean {
    if (!/^[1-9][0-9]*$/.test(value)) {
      return false;
    }

    return BigInt(value) <= MAX_BIGINT;
  }

  private hasPgCode(error: unknown, code: string): boolean {
    return (
      error instanceof QueryFailedError &&
      (error.driverError as { code?: string } | undefined)?.code === code
    );
  }
}
