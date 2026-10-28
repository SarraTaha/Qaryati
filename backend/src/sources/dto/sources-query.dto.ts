import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Max,
  Min,
} from 'class-validator';

export enum SourceSortBy {
  Title = 'title',
  SourceType = 'sourceType',
  CreatedAt = 'createdAt',
}

export enum SourceSortOrder {
  Asc = 'ASC',
  Desc = 'DESC',
}

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

const parsePageNumber = ({ value }: { value: unknown }): unknown => {
  if (typeof value !== 'string' || !/^[0-9]+$/.test(value)) {
    return value;
  }

  return Number(value);
};

export class SourcesQueryDto {
  @ApiPropertyOptional({
    description: 'Search source titles, references and publishers.',
    example: 'Palestinian',
    maxLength: 150,
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(1, 150)
  search?: string;

  @ApiPropertyOptional({
    description: 'Page number, starting from 1.',
    default: 1,
    minimum: 1,
    type: Number,
  })
  @Transform(parsePageNumber)
  @IsInt()
  @Min(1)
  page: number = 1;

  @ApiPropertyOptional({
    description: 'Number of results per page, maximum 100.',
    default: 10,
    minimum: 1,
    maximum: 100,
    type: Number,
  })
  @Transform(parsePageNumber)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 10;

  @ApiPropertyOptional({
    enum: SourceSortBy,
    default: SourceSortBy.Title,
  })
  @IsEnum(SourceSortBy)
  sortBy: SourceSortBy = SourceSortBy.Title;

  @ApiPropertyOptional({
    enum: SourceSortOrder,
    default: SourceSortOrder.Asc,
  })
  @IsEnum(SourceSortOrder)
  sortOrder: SourceSortOrder = SourceSortOrder.Asc;
}
