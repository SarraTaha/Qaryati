import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Source } from '../entities/source.entity';

export class SourceResponseDto {
  @ApiProperty({ example: '1', type: String })
  id!: string;

  @ApiProperty({ example: 'PCBS Population Census 2017' })
  title!: string;

  @ApiProperty({ example: 'REPORT' })
  sourceType!: string;

  @ApiPropertyOptional({ example: 'https://www.pcbs.gov.ps/', nullable: true })
  url!: string | null;

  @ApiPropertyOptional({
    example: 'Population Census Report, 2017',
    nullable: true,
  })
  reference!: string | null;

  @ApiPropertyOptional({
    example: 'Palestinian Central Bureau of Statistics',
    nullable: true,
  })
  authorPublisher!: string | null;

  @ApiPropertyOptional({ example: 2017, nullable: true })
  publicationYear!: number | null;

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt!: Date;

  @ApiProperty({ type: String, format: 'date-time' })
  updatedAt!: Date;

  static fromEntity(source: Source): SourceResponseDto {
    return {
      id: source.id,
      title: source.title,
      sourceType: source.sourceType,
      url: source.url,
      reference: source.reference,
      authorPublisher: source.authorPublisher,
      publicationYear: source.publicationYear,
      createdAt: source.createdAt,
      updatedAt: source.updatedAt,
    };
  }
}
