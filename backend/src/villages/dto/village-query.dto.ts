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
import { IsBigIntIdString } from '../../common/validators/is-bigint-id-string.decorator';

export enum VillageSortBy {
  NameAr = 'nameAr',
  NameEn = 'nameEn',
  CreatedAt = 'createdAt',
}

export enum VillageSortOrder {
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

export class VillageQueryDto {
  @ApiPropertyOptional({
    description: 'Search Arabic, English and alternative village names.',
    example: 'Beit',
    maxLength: 150,
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(1, 150)
  search?: string;

  @ApiPropertyOptional({
    description: 'Filter by governorate BIGINT ID.',
    example: '11',
    type: String,
  })
  @IsOptional()
  @IsBigIntIdString()
  governorateId?: string;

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
    enum: VillageSortBy,
    default: VillageSortBy.NameAr,
  })
  @IsEnum(VillageSortBy)
  sortBy: VillageSortBy = VillageSortBy.NameAr;

  @ApiPropertyOptional({
    enum: VillageSortOrder,
    default: VillageSortOrder.Asc,
  })
  @IsEnum(VillageSortOrder)
  sortOrder: VillageSortOrder = VillageSortOrder.Asc;
}
