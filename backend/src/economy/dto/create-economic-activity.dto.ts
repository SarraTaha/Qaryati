import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { EconomicActivityType } from '../entities/economic-activity.entity';

export class CreateEconomicActivityDto {
  @ApiProperty({ example: 'صناعة الصابون' })
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/, { message: 'Name cannot be blank' })
  @MaxLength(500)
  nameAr!: string;

  @ApiPropertyOptional({ example: 'Soap making' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/, { message: 'Name cannot be blank' })
  @MaxLength(500)
  nameEn?: string;

  @ApiProperty({
    enum: EconomicActivityType,
    example: EconomicActivityType.LOCAL_INDUSTRY,
  })
  @IsEnum(EconomicActivityType)
  activityType!: EconomicActivityType;

  @ApiPropertyOptional({ example: 'Traditional local soap production' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/, { message: 'Description cannot be blank' })
  @MaxLength(4000)
  description?: string;

  @ApiPropertyOptional({ example: 'Local municipality records' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/, { message: 'Source reference cannot be blank' })
  @MaxLength(2000)
  sourceReference?: string;
}
