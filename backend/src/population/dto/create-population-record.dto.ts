
import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsInt, IsString, Length, Max, Min } from 'class-validator';

export class CreatePopulationRecordDto {
  @ApiProperty({
    description: 'Year of the population record',
    example: 2020,
    minimum: 1800,
    maximum: 2100,
  })
  @IsInt()
  @Min(1800)
  @Max(2100)
  referenceYear!: number;

  @ApiProperty({
    description: 'Number of people living in the village',
    example: 1500,
    minimum: 1,
  })
  @IsInt()
  @Min(1)
  @Max(2147483647)
  population!: number;

  @ApiProperty({
    description: 'Reference or source of the population data',
    example: 'PCBS Census Report',
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Length(1, 2000)
  sourceReference!: string;
}
