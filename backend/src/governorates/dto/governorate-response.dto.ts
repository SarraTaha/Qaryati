import { ApiProperty } from '@nestjs/swagger';
import type { Governorate } from '../entities/governorate.entity';

export class GovernorateResponseDto {
  @ApiProperty({
    description: 'BIGINT identifier, serialized as a string.',
    example: '11',
  })
  id!: string;

  @ApiProperty({ example: 'الخليل' })
  nameAr!: string;

  @ApiProperty({ example: 'Hebron' })
  nameEn!: string;

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt!: Date;

  @ApiProperty({ type: String, format: 'date-time' })
  updatedAt!: Date;

  static fromEntity(entity: Governorate): GovernorateResponseDto {
    const dto = new GovernorateResponseDto();
    dto.id = entity.id;
    dto.nameAr = entity.nameAr;
    dto.nameEn = entity.nameEn;
    dto.createdAt = entity.createdAt;
    dto.updatedAt = entity.updatedAt;
    return dto;
  }
}
