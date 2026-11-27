import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  VillageRelationship,
  VillageRelationshipType,
} from '../entities/village-relationship.entity';

export class VillageRelationshipResponseDto {
  @ApiProperty({ example: '1', type: String })
  id!: string;

  @ApiProperty({ example: '5', type: String })
  villageId!: string;

  @ApiPropertyOptional({
    example: '12',
    type: String,
    nullable: true,
  })
  relatedVillageId!: string | null;

  @ApiPropertyOptional({
    example: 'Nablus',
    nullable: true,
  })
  relatedPlaceName!: string | null;

  @ApiProperty({
    enum: VillageRelationshipType,
    example: VillageRelationshipType.NEARBY,
  })
  relationshipType!: VillageRelationshipType;

  @ApiProperty({
    example: '2026-10-24T12:00:00.000Z',
  })
  createdAt!: Date;

  static fromEntity(
    entity: VillageRelationship,
  ): VillageRelationshipResponseDto {
    const dto = new VillageRelationshipResponseDto();

    dto.id = entity.id;
    dto.villageId = entity.villageId;
    dto.relatedVillageId = entity.relatedVillageId;
    dto.relatedPlaceName = entity.relatedPlaceName;
    dto.relationshipType = entity.relationshipType;
    dto.createdAt = entity.createdAt;

    return dto;
  }
}
