import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import {
  ApiBadGatewayResponse,
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiGatewayTimeoutResponse,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { Roles } from '../../auth/roles.decorator';
import { RolesGuard } from '../../auth/roles.guard';
import { ErrorResponseDto } from '../../common/dto/api-response.dto';
import { RoleName } from '../../identity/entities/role.entity';
import type { GeocodingResult } from './geocoding-provider.interface';
import { GeocodingSearchDto } from './geocoding-search.dto';
import { GeocodingService } from './geocoding.service';

@ApiTags('geocoding')
@ApiBearerAuth()
@ApiUnauthorizedResponse({
  type: ErrorResponseDto,
  description: 'A valid JWT access token is required.',
})
@ApiForbiddenResponse({
  type: ErrorResponseDto,
  description: 'ADMIN, EDITOR, or VIEWER role required.',
})
@Controller('geocoding')
@UseGuards(JwtAuthGuard, RolesGuard)
export class GeocodingController {
  constructor(private readonly geocoding: GeocodingService) {}

  @Get('search')
  @Roles(RoleName.Admin, RoleName.Editor, RoleName.Viewer)
  @ApiOperation({
    summary: 'Search places through an external geocoding provider',
    description:
      'Read-only manual search. Does not update any village. ' +
      'Results are based on OpenStreetMap contributors. ' +
      'Do not use this endpoint for autocomplete or bulk geocoding.',
  })
  @ApiOkResponse({
    description: 'Normalized geocoding results; an empty array means no match.',
    schema: {
      type: 'array',
      items: {
        type: 'object',
        required: [
          'displayName',
          'latitude',
          'longitude',
          'provider',
          'externalId',
        ],
        properties: {
          displayName: {
            type: 'string',
            example: 'Hebron, Palestine',
          },
          latitude: {
            type: 'number',
            example: 31.5326,
          },
          longitude: {
            type: 'number',
            example: 35.0998,
          },
          provider: {
            type: 'string',
            example: 'nominatim',
          },
          externalId: {
            type: 'string',
            example: '123456',
          },
        },
      },
    },
  })
  @ApiBadRequestResponse({
    type: ErrorResponseDto,
    description: 'Query must be a string between 2 and 150 characters.',
  })
  @ApiBadGatewayResponse({
    type: ErrorResponseDto,
    description: 'Invalid response from the external provider.',
  })
  @ApiServiceUnavailableResponse({
    type: ErrorResponseDto,
    description:
      'External provider unavailable, rate-limited, or temporarily busy.',
  })
  @ApiGatewayTimeoutResponse({
    type: ErrorResponseDto,
    description: 'The external provider did not respond in time.',
  })
  search(@Query() dto: GeocodingSearchDto): Promise<GeocodingResult[]> {
    return this.geocoding.search(dto.query);
  }
}
