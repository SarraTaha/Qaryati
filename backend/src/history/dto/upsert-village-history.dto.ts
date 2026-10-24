import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, Matches, MaxLength } from 'class-validator';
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
}
