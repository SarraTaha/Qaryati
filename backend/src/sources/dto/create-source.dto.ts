import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  Length,
  Max,
  Min,
} from 'class-validator';

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class CreateSourceDto {
  @ApiProperty({ example: 'PCBS Population Census 2017' })
  @Transform(trim)
  @IsString()
  @Length(1, 500)
  title!: string;

  @ApiProperty({ example: 'REPORT' })
  @Transform(trim)
  @IsString()
  @Length(1, 100)
  sourceType!: string;

  @ApiPropertyOptional({ example: 'https://www.pcbs.gov.ps/' })
  @Transform(trim)
  @IsOptional()
  @IsUrl({ require_protocol: true })
  @Length(1, 2000)
  url?: string | null;

  @ApiPropertyOptional({ example: 'Population Census Report, 2017' })
  @Transform(trim)
  @IsOptional()
  @IsString()
  @Length(1, 2000)
  reference?: string | null;

  @ApiPropertyOptional({ example: 'Palestinian Central Bureau of Statistics' })
  @Transform(trim)
  @IsOptional()
  @IsString()
  @Length(1, 500)
  authorPublisher?: string | null;

  @ApiPropertyOptional({ example: 2017, minimum: 1, maximum: 2100 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(2100)
  publicationYear?: number | null;
}
