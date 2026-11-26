import { ApiProperty } from '@nestjs/swagger';
import { RoleName } from '../../identity/entities/role.entity';

export class ErrorResponseDto {
  @ApiProperty({ example: 400 })
  statusCode!: number;

  @ApiProperty({
    example: 'Unauthorized',
    oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }],
  })
  message!: string | string[];

  @ApiProperty({ example: 'Bad Request' })
  error!: string;

  @ApiProperty({ example: '/api/v1/users' })
  path!: string;

  @ApiProperty({ example: '2026-10-17T12:00:00.000Z' })
  timestamp!: string;

  @ApiProperty({ example: 'd45d97c0-2584-44ee-8938-1cc24cc9541c' })
  correlationId!: string;
}

export class PublicUserResponseDto {
  @ApiProperty({ example: '9223372036854775806', type: String })
  id!: string;

  @ApiProperty({ example: 'afnan@example.com' })
  email!: string;

  @ApiProperty({ example: 'Afnan' })
  fullName!: string;

  @ApiProperty({ enum: RoleName, isArray: true })
  roles!: RoleName[];

  @ApiProperty({ example: true })
  isActive!: boolean;
}

export class AuthResponseDto {
  @ApiProperty()
  accessToken!: string;

  @ApiProperty()
  refreshToken!: string;

  @ApiProperty({ example: 'Bearer' })
  tokenType!: 'Bearer';

  @ApiProperty({ type: PublicUserResponseDto })
  user!: PublicUserResponseDto;
}

export class PaginationMetaDto {
  @ApiProperty({ example: 1 })
  page!: number;

  @ApiProperty({ example: 20 })
  limit!: number;

  @ApiProperty({ example: 42 })
  total!: number;

  @ApiProperty({ example: 3 })
  totalPages!: number;
}

export class PaginatedUsersResponseDto {
  @ApiProperty({ type: PublicUserResponseDto, isArray: true })
  data!: PublicUserResponseDto[];

  @ApiProperty({ type: PaginationMetaDto })
  meta!: PaginationMetaDto;
}
