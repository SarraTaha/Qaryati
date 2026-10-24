import { ApiProperty } from '@nestjs/swagger';

import {
  IsIn,
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
export class CreateCulturalHeritageDto {
  @ApiProperty({ example: 'A historical event' })
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/, { message: 'Value cannot be blank' })
  @MaxLength(500)
  title!: string;

  @ApiProperty({ example: 'TRADITION' })
  @IsIn([
    'TRADITION',
    'TRADITIONAL_FOOD',
    'FOLKLORE',
    'FESTIVAL',
    'ARCHITECTURAL_TRADITION',
    'OTHER',
  ])
  heritageType!: string;

  @ApiProperty({ example: 'Documented account' })
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/, { message: 'Value cannot be blank' })
  @MaxLength(4000)
  description!: string;

  @ApiProperty({ example: 'Archive catalogue reference' })
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/, { message: 'Value cannot be blank' })
  @MaxLength(2000)
  sourceReference!: string;
}
