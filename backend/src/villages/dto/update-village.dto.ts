import { ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { Coordinate } from './coordinate.decorator';
import { CreateVillageDto } from './create-village.dto';

/**
 * DTO for updating an existing village.
 *
 * Every field is optional. PartialType would add @IsOptional() to the
 * coordinates, which would switch off the "latitude and longitude together"
 * rule, so the two coordinates are removed from the partial and declared again
 * with their own validator.
 */
export class UpdateVillageDto extends PartialType(
  OmitType(CreateVillageDto, ['latitude', 'longitude'] as const),
) {
  @ApiPropertyOptional({
    description:
      'Latitude in [-90, 90], max 6 decimals. Must be sent together with longitude.',
    example: '31.620400',
    type: String,
  })
  @Coordinate('latitude')
  latitude?: string;

  @ApiPropertyOptional({
    description:
      'Longitude in [-180, 180], max 6 decimals. Must be sent together with latitude.',
    example: '35.117100',
    type: String,
  })
  @Coordinate('longitude')
  longitude?: string;

  @ApiPropertyOptional({
    description: 'Origin or meaning of the village name.',
    example: 'Named after a historical landmark.',
    maxLength: 2000,
    nullable: true,
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  nameOrigin?: string | null;
}
