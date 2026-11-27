import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

export class GeocodingSearchDto {
  @ApiProperty({
    description:
      'Village or place name to search for. Search is manual, not autocomplete.',
    example: 'بيت أمر',
    minLength: 2,
    maxLength: 150,
  })
  @Transform(({ value }: { value: unknown }): unknown =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  @MaxLength(150)
  query!: string;
}
