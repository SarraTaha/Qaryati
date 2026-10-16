import { ApiProperty } from '@nestjs/swagger';
import { IsString, Length } from 'class-validator';

export class RefreshTokenDto {
  @ApiProperty({
    description: 'Opaque refresh token returned by login or refresh',
  })
  @IsString()
  @Length(80, 200)
  refreshToken!: string;
}
