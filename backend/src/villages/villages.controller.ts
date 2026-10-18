import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiCreatedResponse,
  ApiExtraModels,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
  getSchemaPath,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { ErrorResponseDto } from '../common/dto/api-response.dto';
import { PositiveBigIntPipe } from '../common/pipes/positive-bigint.pipe';
import { RoleName } from '../identity/entities/role.entity';
import { CreateVillageDto } from './dto/create-village.dto';
import { VillageResponseDto } from './dto/village-response.dto';
import { VillagesService } from './villages.service';

@ApiTags('villages')
@ApiBearerAuth()
@Controller('villages')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiExtraModels(ErrorResponseDto)
@ApiUnauthorizedResponse({
  type: ErrorResponseDto,
  description: 'Missing, invalid, or disabled access token.',
})
export class VillagesController {
  constructor(private readonly villagesService: VillagesService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @Roles(RoleName.Admin, RoleName.Editor)
  @ApiOperation({
    summary: 'Create a village',
    description:
      'Roles: ADMIN, EDITOR. latitude and longitude must be sent together or both omitted.',
  })
  @ApiBody({
    type: CreateVillageDto,
    examples: {
      withCoordinates: {
        summary: 'Village with coordinates',
        value: {
          nameAr: 'بيت أمر',
          nameEn: 'Beit Ummar',
          governorateId: '11',
          latitude: '31.620400',
          longitude: '35.117100',
          locationDescription: 'North of Hebron, along the road to Bethlehem.',
        },
      },
      minimal: {
        summary: 'Minimal village',
        value: { nameAr: 'بيت أمر', governorateId: '11' },
      },
    },
  })
  @ApiCreatedResponse({ type: VillageResponseDto })
  @ApiBadRequestResponse({
    description: 'Validation failed.',
    schema: {
      allOf: [{ $ref: getSchemaPath(ErrorResponseDto) }],
      example: {
        statusCode: 400,
        message: [
          'latitude must be a decimal between -90 and 90 with at most 6 decimal places',
          'governorateId must be a positive integer string between 1 and 9223372036854775807',
        ],
        error: 'Bad Request',
        path: '/api/v1/villages',
        timestamp: '2026-10-17T12:00:00.000Z',
        correlationId: 'd45d97c0-2584-44ee-8938-1cc24cc9541c',
      },
    },
  })
  @ApiForbiddenResponse({
    type: ErrorResponseDto,
    description: 'ADMIN or EDITOR role required.',
  })
  @ApiUnprocessableEntityResponse({
    description: 'The referenced governorate does not exist.',
    schema: {
      allOf: [{ $ref: getSchemaPath(ErrorResponseDto) }],
      example: {
        statusCode: 422,
        message: "'Governorate with id 999 does not exist'",
        error: 'Unprocessable Entity',
        path: '/api/v1/villages',
        timestamp: '2026-10-17T12:00:00.000Z',
        correlationId: 'd45d97c0-2584-44ee-8938-1cc24cc9541c',
      },
    },
  })
  create(@Body() dto: CreateVillageDto): Promise<VillageResponseDto> {
    return this.villagesService.create(dto);
  }

  @Get()
  @Roles(RoleName.Admin, RoleName.Editor, RoleName.Viewer)
  @ApiOperation({
    summary: 'List villages',
    description:
      'Roles: ADMIN, EDITOR, VIEWER. Ordered by id. Pagination, search, filtering and sorting will be added in a later task.',
  })
  @ApiOkResponse({ type: VillageResponseDto, isArray: true })
  @ApiForbiddenResponse({
    type: ErrorResponseDto,
    description: 'No valid role.',
  })
  findAll(): Promise<VillageResponseDto[]> {
    return this.villagesService.findAll();
  }

  @Get(':id')
  @Roles(RoleName.Admin, RoleName.Editor, RoleName.Viewer)
  @ApiOperation({
    summary: 'Get a village by ID',
    description: 'Roles: ADMIN, EDITOR, VIEWER.',
  })
  @ApiParam({
    name: 'id',
    type: String,
    description: 'Positive BIGINT identifier, sent as a string.',
    example: '1',
  })
  @ApiOkResponse({ type: VillageResponseDto })
  @ApiBadRequestResponse({
    description: 'id is not a valid BIGINT string.',
    schema: {
      allOf: [{ $ref: getSchemaPath(ErrorResponseDto) }],
      example: {
        statusCode: 400,
        message:
          "'id must be a positive integer string between 1 and 9223372036854775807'",
        error: 'Bad Request',
        path: '/api/v1/villages/abc',
        timestamp: '2026-10-17T12:00:00.000Z',
        correlationId: 'd45d97c0-2584-44ee-8938-1cc24cc9541c',
      },
    },
  })
  @ApiForbiddenResponse({
    type: ErrorResponseDto,
    description: 'No valid role.',
  })
  @ApiNotFoundResponse({
    description: 'Village does not exist.',
    schema: {
      allOf: [{ $ref: getSchemaPath(ErrorResponseDto) }],
      example: {
        statusCode: 404,
        message: "'Village with id 999 was not found'",
        error: 'Not Found',
        path: '/api/v1/villages/999',
        timestamp: '2026-10-17T12:00:00.000Z',
        correlationId: 'd45d97c0-2584-44ee-8938-1cc24cc9541c',
      },
    },
  })
  findOne(
    @Param('id', PositiveBigIntPipe) id: string,
  ): Promise<VillageResponseDto> {
    return this.villagesService.findOne(id);
  }
}
