import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateBy,
} from 'class-validator';
export class CreateLandmarkDto {
  @ApiProperty({ example: 'Ø¹ÙŠÙ† Ø§Ù„Ù‚Ø±ÙŠØ©' })
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/, { message: 'Value cannot be blank' })
  @MaxLength(500)
  nameAr!: string;

  @ApiPropertyOptional({ example: 'Village Spring' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/, { message: 'Value cannot be blank' })
  @MaxLength(500)
  nameEn?: string | null;

  @ApiProperty({ example: 'SPRING' })
  @IsIn([
    'ARCHAEOLOGICAL_SITE',
    'HISTORIC_BUILDING',
    'SPRING',
    'RELIGIOUS_SITE',
    'VIEWPOINT',
    'OTHER',
  ])
  landmarkType!: string;

  @ApiPropertyOptional({ example: 'Documented account' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/, { message: 'Value cannot be blank' })
  @MaxLength(4000)
  description?: string | null;

  @ApiPropertyOptional({ example: '31.500000' })
  @IsOptional()
  @IsString()
  @Matches(/^-?\d{1,3}(?:\.\d{1,6})?$/, {
    message: 'Coordinate must be a decimal string with at most 6 places',
  })
  latitude?: string | null;

  @ApiPropertyOptional({ example: '35.250000' })
  @IsOptional()
  @IsString()
  @Matches(/^-?\d{1,3}(?:\.\d{1,6})?$/, {
    message: 'Coordinate must be a decimal string with at most 6 places',
  })
  longitude?: string | null;

  @ApiProperty({ example: 'Archive catalogue reference' })
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/, { message: 'Value cannot be blank' })
  @MaxLength(2000)
  sourceReference!: string;

  @ApiPropertyOptional({
    description: 'Optional linked source ID (positive BIGINT as a string)',
    example: '1',
    type: String,
  })
  @IsOptional()
  @IsString()
  @ValidateBy({
    name: 'positiveBigInt',
    validator: {
      validate: (value: unknown) =>
        typeof value === 'string' &&
        /^[1-9]\d*$/.test(value) &&
        value.length <= 19 &&
        (value.length < 19 || value <= '9223372036854775807'),
      defaultMessage: () => 'sourceId must be a valid positive BIGINT',
    },
  })
  sourceId?: string;

  // Pair validation runs for each coordinate even when the partner is omitted.
}
