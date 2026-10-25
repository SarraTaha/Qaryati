import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsString, Length, Matches, ValidateIf } from 'class-validator';
import { VillageRelationshipType } from '../entities/village-relationship.entity';

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class CreateVillageRelationshipDto {
  @ApiProperty({
    description: 'Type of geographic or administrative relationship.',
    enum: VillageRelationshipType,
    example: VillageRelationshipType.NEARBY,
  })
  @IsEnum(VillageRelationshipType)
  relationshipType!: VillageRelationshipType;

  @ApiPropertyOptional({
    description:
      'ID of another village already registered in Qaryati. Provide either this field or relatedPlaceName.',
    example: '12',
    type: String,
  })
  @ValidateIf(
    (dto: CreateVillageRelationshipDto) =>
      dto.relatedPlaceName === undefined || dto.relatedVillageId !== undefined,
  )
  @IsString()
  @Matches(/^[1-9][0-9]*$/)
  relatedVillageId?: string;

  @ApiPropertyOptional({
    description:
      'Name of a nearby locality, city or local council that is not represented by a village ID.',
    example: 'Nablus',
    minLength: 1,
    maxLength: 200,
  })
  @ValidateIf(
    (dto: CreateVillageRelationshipDto) =>
      dto.relatedVillageId === undefined || dto.relatedPlaceName !== undefined,
  )
  @Transform(trim)
  @IsString()
  @Length(1, 200)
  relatedPlaceName?: string;
}
