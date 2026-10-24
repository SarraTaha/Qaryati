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
}
