import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { PopulationRecord } from '../population-record.entity';
import { VerificationStatus } from '../../verification/verification-workflow';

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
    description: 'Linked structured source ID',
    example: '1',
    type: String,
    nullable: true,
  })
  sourceId!: string | null;

  @ApiProperty({
    description: 'Current verification status',
    enum: VerificationStatus,
    example: VerificationStatus.Draft,
  })
  verificationStatus!: VerificationStatus;

  @ApiPropertyOptional({
    description: 'Reviewer user ID',
    type: String,
    nullable: true,
  })
  reviewedByUserId!: string | null;

  @ApiPropertyOptional({
    description: 'Review timestamp',
    type: String,
    format: 'date-time',
    nullable: true,
  })
  reviewedAt!: Date | null;

  @ApiPropertyOptional({
    description: 'Rejection reason',
    type: String,
    nullable: true,
  })
  rejectionReason!: string | null;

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

    // Newly created entities may not have DB defaults hydrated yet.
    dto.verificationStatus =
      entity.verification?.status ?? VerificationStatus.Draft;

    dto.reviewedByUserId = entity.verification?.reviewedByUserId ?? null;

    dto.reviewedAt = entity.verification?.reviewedAt ?? null;

    dto.rejectionReason = entity.verification?.rejectionReason ?? null;

    dto.createdAt = entity.createdAt;
    dto.updatedAt = entity.updatedAt;

    return dto;
  }
}
