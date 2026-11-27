import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, Length } from 'class-validator';
import { IsBigIntIdString } from '../../common/validators/is-bigint-id-string.decorator';
import { Coordinate } from './coordinate.decorator';

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class CreateVillageDto {
  @ApiProperty({
    description: 'Current Arabic name of the village.',
    example: 'بيت أمر',
    minLength: 1,
    maxLength: 150,
  })
  @Transform(trim)
  @IsString()
  @Length(1, 150, { message: 'nameAr must be between 1 and 150 characters' })
  nameAr!: string;

  @ApiPropertyOptional({
    description: 'English representation of the name, when available.',
    example: 'Beit Ummar',
    maxLength: 150,
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(1, 150, { message: 'nameEn must be between 1 and 150 characters' })
  nameEn?: string;

  @ApiProperty({
    description:
      'Existing governorate ID. Send it as a string, not a JSON number.',
    example: '11',
    pattern: '^[1-9][0-9]{0,18}$',
  })
  @IsBigIntIdString()
  governorateId!: string;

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
    description: 'Free-text description of where the village is located.',
    example: 'North of Hebron, along the road to Bethlehem.',
    maxLength: 2000,
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(1, 2000, {
    message: 'locationDescription must be between 1 and 2000 characters',
  })
  locationDescription?: string;
}
