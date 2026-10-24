import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
export class CreateLandmarkDto {
  @ApiProperty({ example: 'عين القرية' })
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

  // Pair validation runs for each coordinate even when the partner is omitted.
}
