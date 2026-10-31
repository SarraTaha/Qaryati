import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, Matches, MaxLength } from 'class-validator';

export class ResolvePopulationConflictDto {
  @ApiProperty({ example: '12', description: 'Accepted population record ID' })
  @IsString()
  @Matches(/^[1-9]\d*$/)
  acceptedClaimId!: string;

  @ApiProperty({
    example: 'Accepted after comparing the cited census sources.',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  resolutionNote!: string;
}
