import { ApiProperty } from '@nestjs/swagger';
import {
  VillageAlternativeName,
  VillageNameType,
} from '../entities/village-alternative-name.entity';

export class VillageAlternativeNameResponseDto {
  @ApiProperty({
    description: 'BIGINT identifier returned as a string.',
    example: '1',
  })
  id!: string;

  @ApiProperty({
    description: 'Village BIGINT identifier returned as a string.',
    example: '1',
  })
  villageId!: string;

  @ApiProperty({
    example: 'Bayt Ummar',
  })
  name!: string;

  @ApiProperty({
    enum: VillageNameType,
    example: VillageNameType.Transliteration,
  })
  nameType!: VillageNameType;

  @ApiProperty({
    type: String,
    nullable: true,
    example: 'en',
  })
  languageCode!: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    example: 'Historical village records',
  })
  sourceReference!: string | null;

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt!: Date;

  @ApiProperty({ type: String, format: 'date-time' })
  updatedAt!: Date;

  static fromEntity(
    entity: VillageAlternativeName,
  ): VillageAlternativeNameResponseDto {
    const dto = new VillageAlternativeNameResponseDto();

    dto.id = entity.id;
    dto.villageId = entity.villageId;
    dto.name = entity.name;
    dto.nameType = entity.nameType;
    dto.languageCode = entity.languageCode;
    dto.sourceReference = entity.sourceReference;
    dto.createdAt = entity.createdAt;
    dto.updatedAt = entity.updatedAt;

    return dto;
  }
}
