
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,

} from 'class-validator';

export class CreateAgriculturalProductDto {
  @ApiProperty({
    example: 'زيتون',
    description: 'اسم المحصول باللغة العربية',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  nameAr!: string;

  @ApiPropertyOptional({
    example: 'Olives',
    description: 'اسم المحصول باللغة الإنجليزية',
  })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  nameEn?: string;

  @ApiPropertyOptional({
    example: 'من أهم المحاصيل الزراعية في القرية',
    description: 'وصف المحصول الزراعي',
  })
  @IsOptional()
  @IsString()
  description?: string;
    @ApiPropertyOptional({
    example: 'وزارة الزراعة الفلسطينية',
    description: 'مصدر معلومات المحصول الزراعي',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  sourceReference?: string;
}
