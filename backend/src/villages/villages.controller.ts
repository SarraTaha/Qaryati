import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiExtraModels,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
  getSchemaPath,
} from '@nestjs/swagger';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { ErrorResponseDto } from '../common/dto/api-response.dto';
import { PositiveBigIntPipe } from '../common/pipes/positive-bigint.pipe';
import { RoleName } from '../identity/entities/role.entity';
import { CreateVillageAlternativeNameDto } from './dto/create-village-alternative-name.dto';
import { CreateVillageDto } from './dto/create-village.dto';
import { UpdateVillageDto } from './dto/update-village.dto';
import {
  VillageQueryDto,
  VillageSortBy,
  VillageSortOrder,
} from './dto/village-query.dto';
import { VillageAlternativeNameResponseDto } from './dto/village-alternative-name-response.dto';
import { VillageResponseDto } from './dto/village-response.dto';
import { VillagesService } from './villages.service';
import type { PaginatedVillages } from './villages.service';

@ApiTags('villages')
@ApiBearerAuth()
@Controller('villages')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiExtraModels(ErrorResponseDto, VillageResponseDto)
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
  create(
    @Body() dto: CreateVillageDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<VillageResponseDto> {
    return this.villagesService.create(dto, user.sub);
  }

  @Get()
  @Roles(RoleName.Admin, RoleName.Editor, RoleName.Viewer)
  @ApiOperation({
    summary: 'Search and list villages',
    description:
      'Roles: ADMIN, EDITOR, VIEWER. Searches Arabic, English and alternative names. BREAKING CHANGE: returns a paginated object instead of an array.',
  })
  @ApiQuery({
    name: 'search',
    required: false,
    type: String,
    description: 'Name search, up to 150 characters.',
  })
  @ApiQuery({
    name: 'governorateId',
    required: false,
    type: String,
    description: 'Positive BIGINT governorate ID as a string.',
  })
  @ApiQuery({
    name: 'page',
    required: false,
    type: Number,
    example: 1,
    description: 'Page number, minimum 1.',
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    type: Number,
    example: 10,
    description: 'Page size, 1 to 100.',
  })
  @ApiQuery({
    name: 'sortBy',
    required: false,
    enum: VillageSortBy,
    example: VillageSortBy.NameAr,
  })
  @ApiQuery({
    name: 'sortOrder',
    required: false,
    enum: VillageSortOrder,
    example: VillageSortOrder.Asc,
  })
  @ApiOkResponse({
    description:
      'Paginated villages; previously this endpoint returned a plain array.',
    schema: {
      type: 'object',
      required: ['items', 'page', 'limit', 'total', 'totalPages'],
      properties: {
        items: {
          type: 'array',
          items: { $ref: getSchemaPath(VillageResponseDto) },
        },
        page: { type: 'integer', example: 1 },
        limit: { type: 'integer', example: 10 },
        total: { type: 'integer', example: 25 },
        totalPages: { type: 'integer', example: 3 },
      },
    },
  })
  @ApiBadRequestResponse({
    type: ErrorResponseDto,
    description: 'Invalid search, governorate, page, limit or sort parameters.',
  })
  @ApiForbiddenResponse({
    type: ErrorResponseDto,
    description: 'No valid role.',
  })
  findAll(@Query() query: VillageQueryDto): Promise<PaginatedVillages> {
    return this.villagesService.findAll(query);
  }

  @Patch(':id')
  @Roles(RoleName.Admin, RoleName.Editor)
  @ApiOperation({
    summary: 'Update a village',
    description:
      'Roles: ADMIN, EDITOR. Only provided fields are updated. Latitude and longitude must be provided together when changing coordinates.',
  })
  @ApiParam({
    name: 'id',
    type: String,
    description: 'Positive BIGINT identifier, sent as a string.',
    example: '1',
  })
  @ApiBody({
    type: UpdateVillageDto,
    examples: {
      updateNameOrigin: {
        summary: 'Update village name origin',
        value: {
          nameOrigin: 'Named after a historical landmark.',
        },
      },
      updateDetails: {
        summary: 'Update village details',
        value: {
          nameEn: 'Beit Ummar',
          locationDescription: 'North of Hebron.',
        },
      },
      updateCoordinates: {
        summary: 'Update both coordinates',
        value: {
          latitude: '31.620400',
          longitude: '35.117100',
        },
      },
    },
  })
  @ApiOkResponse({
    type: VillageResponseDto,
    description: 'Village updated successfully.',
  })
  @ApiBadRequestResponse({
    type: ErrorResponseDto,
    description: 'Invalid village ID or request body.',
  })
  @ApiForbiddenResponse({
    type: ErrorResponseDto,
    description: 'ADMIN or EDITOR role required.',
  })
  @ApiNotFoundResponse({
    type: ErrorResponseDto,
    description: 'Village does not exist.',
  })
  @ApiUnprocessableEntityResponse({
    type: ErrorResponseDto,
    description: 'The referenced governorate does not exist.',
  })
  update(
    @Param('id', PositiveBigIntPipe) id: string,
    @Body() dto: UpdateVillageDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<VillageResponseDto> {
    return this.villagesService.update(id, dto, user.sub);
  }

  @Post(':id/names')
  @HttpCode(HttpStatus.CREATED)
  @Roles(RoleName.Admin, RoleName.Editor)
  @ApiOperation({
    summary: 'Add an alternative village name',
    description:
      'Roles: ADMIN, EDITOR. Add an alternative, historical, transliterated or former name to an existing village.',
  })
  @ApiParam({
    name: 'id',
    type: String,
    description: 'Positive BIGINT village identifier.',
    example: '1',
  })
  @ApiBody({
    type: CreateVillageAlternativeNameDto,
    examples: {
      transliteration: {
        summary: 'Add a transliterated name',
        value: {
          name: 'Bayt Ummar',
          nameType: 'TRANSLITERATION',
          languageCode: 'en',
          sourceReference: 'Historical village records',
        },
      },
      historical: {
        summary: 'Add a historical name',
        value: {
          name: 'Old village name',
          nameType: 'HISTORICAL',
        },
      },
    },
  })
  @ApiCreatedResponse({
    type: VillageAlternativeNameResponseDto,
    description: 'Alternative village name created successfully.',
  })
  @ApiBadRequestResponse({
    type: ErrorResponseDto,
    description: 'Invalid village ID, name, type or language code.',
  })
  @ApiForbiddenResponse({
    type: ErrorResponseDto,
    description: 'ADMIN or EDITOR role required.',
  })
  @ApiNotFoundResponse({
    type: ErrorResponseDto,
    description: 'Village does not exist.',
  })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description:
      'An equivalent name with the same type and language already exists for this village.',
  })
  addAlternativeName(
    @Param('id', PositiveBigIntPipe) id: string,
    @Body() dto: CreateVillageAlternativeNameDto,
  ): Promise<VillageAlternativeNameResponseDto> {
    return this.villagesService.addAlternativeName(id, dto);
  }

  @Get(':id/names')
  @Roles(RoleName.Admin, RoleName.Editor, RoleName.Viewer)
  @ApiOperation({
    summary: 'List alternative village names',
    description:
      'Roles: ADMIN, EDITOR, VIEWER. Names are sorted by type, name and ID.',
  })
  @ApiParam({
    name: 'id',
    type: String,
    description: 'Positive BIGINT village identifier.',
    example: '1',
  })
  @ApiOkResponse({
    type: VillageAlternativeNameResponseDto,
    isArray: true,
    description: 'Alternative names belonging to the village.',
  })
  @ApiBadRequestResponse({
    type: ErrorResponseDto,
    description: 'Invalid village ID.',
  })
  @ApiForbiddenResponse({
    type: ErrorResponseDto,
    description: 'No valid role.',
  })
  @ApiNotFoundResponse({
    type: ErrorResponseDto,
    description: 'Village does not exist.',
  })
  findAlternativeNames(
    @Param('id', PositiveBigIntPipe) id: string,
  ): Promise<VillageAlternativeNameResponseDto[]> {
    return this.villagesService.findAlternativeNames(id);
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
