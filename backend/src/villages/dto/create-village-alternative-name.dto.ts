import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsOptional, IsString, Length, Matches } from 'class-validator';
import { VillageNameType } from '../entities/village-alternative-name.entity';

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class CreateVillageAlternativeNameDto {
  @ApiProperty({
    description: 'Alternative or historical name of the village.',
    example: 'Bayt Ummar',
    minLength: 1,
    maxLength: 150,
  })
  @Transform(trim)
  @IsString()
  @Length(1, 150)
  name!: string;

  @ApiProperty({
    enum: VillageNameType,
    example: VillageNameType.Transliteration,
  })
  @IsEnum(VillageNameType)
  nameType!: VillageNameType;

  @ApiPropertyOptional({
    description: 'Optional language code, such as ar, en or ar-PS.',
    example: 'en',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Matches(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/)
  @Length(2, 10)
  languageCode?: string;

  @ApiPropertyOptional({
    description: 'Reference documenting the alternative name.',
    example: 'Historical village records',
    maxLength: 2000,
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(1, 2000)
  sourceReference?: string;
}
