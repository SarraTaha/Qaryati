import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  ValidateBy,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
export class CreateCulturalHeritageDto {
  @ApiProperty({ example: 'A historical event' })
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/, { message: 'Value cannot be blank' })
  @MaxLength(500)
  title!: string;

  @ApiProperty({ example: 'TRADITION' })
  @IsIn([
    'TRADITION',
    'TRADITIONAL_FOOD',
    'FOLKLORE',
    'FESTIVAL',
    'ARCHITECTURAL_TRADITION',
    'OTHER',
  ])
  heritageType!: string;

  @ApiProperty({ example: 'Documented account' })
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/, { message: 'Value cannot be blank' })
  @MaxLength(4000)
  description!: string;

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
}
