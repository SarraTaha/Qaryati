import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateBy,
} from 'class-validator';
export class CreateHistoricalEventDto {
  @ApiProperty({ example: 'A historical event' })
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/, { message: 'Value cannot be blank' })
  @MaxLength(500)
  title!: string;

  @ApiProperty({ example: 'Documented account' })
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/, { message: 'Value cannot be blank' })
  @MaxLength(4000)
  description!: string;

  @ApiPropertyOptional({ example: '1948-05-15' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'eventDate must be YYYY-MM-DD' })
  eventDate?: string | null;

  @ApiPropertyOptional({ example: 1948 })
  @IsOptional()
  @IsInt()
  @Min(-5000)
  @Max(3000)
  referenceYear?: number | null;

  @ApiPropertyOptional({ example: 'Early twentieth century' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/, { message: 'Value cannot be blank' })
  @MaxLength(500)
  dateDescription?: string | null;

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
