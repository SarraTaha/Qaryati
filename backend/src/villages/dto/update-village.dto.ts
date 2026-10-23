import { ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import { Coordinate } from './coordinate.decorator';
import { CreateVillageDto } from './create-village.dto';

/**
 * Prepared for the future update operation (no endpoint uses it yet).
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
}
