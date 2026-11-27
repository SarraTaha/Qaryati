import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateBy,
} from 'class-validator';
export class UpsertVillageHistoryDto {
  @ApiProperty({ example: 'Documented overview of the village history' })
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/)
  @MaxLength(10000)
  overview!: string;
  @ApiProperty({ example: 'Palestinian historical archive, document 42' })
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/)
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
