import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { PopulationRecord } from '../population-record.entity';

export class PopulationRecordResponseDto {
  @ApiProperty({
    description: 'Population record ID as a string',
    example: '1',
  })
  id!: string;

  @ApiProperty({
    description: 'Village ID as a string',
    example: '5',
  })
  villageId!: string;

  @ApiProperty({ example: 2020 })
  referenceYear!: number;

  @ApiProperty({ example: 1500 })
  population!: number;

  @ApiProperty({ example: 'PCBS Census Report' })
  sourceReference!: string;

  @ApiPropertyOptional({
    description:
      'Linked source ID, or null for records without a linked source',
    example: '1',
    type: String,
    nullable: true,
  })
  sourceId!: string | null;

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt!: Date;

  @ApiProperty({ type: String, format: 'date-time' })
  updatedAt!: Date;

  static fromEntity(entity: PopulationRecord): PopulationRecordResponseDto {
    const dto = new PopulationRecordResponseDto();

    dto.id = entity.id;
    dto.villageId = entity.villageId;
    dto.referenceYear = entity.referenceYear;
    dto.population = entity.population;
    dto.sourceReference = entity.sourceReference;
    dto.sourceId = entity.sourceId;
    dto.createdAt = entity.createdAt;
    dto.updatedAt = entity.updatedAt;

    return dto;
  }
}
