import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { FacilityType } from '../entities/community-facility.entity';

export class CreateCommunityFacilityDto {
  @ApiProperty({ example: 'مدرسة القرية' })
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/, { message: 'Name cannot be blank' })
  @MaxLength(500)
  nameAr!: string;

  @ApiPropertyOptional({ example: 'Village School' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/, { message: 'Name cannot be blank' })
  @MaxLength(500)
  nameEn?: string;

  @ApiProperty({
    enum: FacilityType,
    example: FacilityType.SCHOOL,
  })
  @IsEnum(FacilityType)
  facilityType!: FacilityType;

  @ApiPropertyOptional({ example: 'A public school serving the village' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/, { message: 'Description cannot be blank' })
  @MaxLength(4000)
  description?: string;

  @ApiPropertyOptional({
    example: '31.500000',
    description: 'Decimal string with up to 6 decimal places',
  })
  @IsOptional()
  @IsString()
  @Matches(/^-?\d{1,3}(?:\.\d{1,6})?$/, {
    message: 'Latitude must be a decimal string with at most 6 places',
  })
  latitude?: string;

  @ApiPropertyOptional({
    example: '35.250000',
    description: 'Decimal string with up to 6 decimal places',
  })
  @IsOptional()
  @IsString()
  @Matches(/^-?\d{1,3}(?:\.\d{1,6})?$/, {
    message: 'Longitude must be a decimal string with at most 6 places',
  })
  longitude?: string;

  @ApiPropertyOptional({ example: 'Local municipality records' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/, { message: 'Source reference cannot be blank' })
  @MaxLength(2000)
  sourceReference?: string;
}
