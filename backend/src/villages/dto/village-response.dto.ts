import { ApiProperty } from '@nestjs/swagger';
import type { Village } from '../entities/village.entity';

export class VillageResponseDto {
  @ApiProperty({
    description: 'BIGINT identifier, serialized as a string.',
    example: '1',
  })
  id!: string;

  @ApiProperty({ example: 'بيت أمر' })
  nameAr!: string;

  @ApiProperty({ type: String, nullable: true, example: 'Beit Ummar' })
  nameEn!: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Origin or meaning of the village name.',
    example: 'Named after a historical landmark.',
  })
  nameOrigin!: string | null;

  @ApiProperty({ description: 'BIGINT identifier as a string.', example: '11' })
  governorateId!: string;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Decimal string (6 places) so precision is never lost.',
    example: '31.620400',
  })
  latitude!: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Decimal string (6 places) so precision is never lost.',
    example: '35.117100',
  })
  longitude!: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    example: 'North of Hebron, along the road to Bethlehem.',
  })
  locationDescription!: string | null;

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt!: Date;

  @ApiProperty({ type: String, format: 'date-time' })
  updatedAt!: Date;

  static fromEntity(entity: Village): VillageResponseDto {
    const dto = new VillageResponseDto();
    dto.id = entity.id;
    dto.nameAr = entity.nameAr;
    dto.nameEn = entity.nameEn;
    dto.nameOrigin = entity.nameOrigin;
    dto.governorateId = entity.governorateId;
    dto.latitude = entity.latitude;
    dto.longitude = entity.longitude;
    dto.locationDescription = entity.locationDescription;
    dto.createdAt = entity.createdAt;
    dto.updatedAt = entity.updatedAt;
    return dto;
  }
}
