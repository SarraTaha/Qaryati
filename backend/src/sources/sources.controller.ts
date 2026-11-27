import {
  Body,
  Controller,
  Delete,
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
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
  getSchemaPath,
} from '@nestjs/swagger';

import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { PositiveBigIntPipe } from '../common/pipes/positive-bigint.pipe';
import { ErrorResponseDto } from '../common/dto/api-response.dto';
import { RoleName } from '../identity/entities/role.entity';

import { CreateSourceDto } from './dto/create-source.dto';
import { SourceResponseDto } from './dto/source-response.dto';
import {
  SourcesQueryDto,
  SourceSortBy,
  SourceSortOrder,
} from './dto/sources-query.dto';
import { UpdateSourceDto } from './dto/update-source.dto';
import { SourcesService } from './sources.service';
import type { PaginatedSources } from './sources.service';

@ApiTags('sources')
@ApiBearerAuth()
@Controller('sources')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiExtraModels(SourceResponseDto)
@ApiUnauthorizedResponse({
  type: ErrorResponseDto,
  description: 'Authentication required.',
})
export class SourcesController {
  constructor(private readonly sourcesService: SourcesService) {}

  @Get()
  @Roles(RoleName.Admin, RoleName.Editor, RoleName.Viewer)
  @ApiOperation({
    summary: 'Search and list sources',
    description:
      'Roles: ADMIN, EDITOR, VIEWER. Returns a paginated object instead of a plain array.',
  })
  @ApiQuery({ name: 'search', required: false, type: String })
  @ApiQuery({ name: 'page', required: false, type: Number, example: 1 })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 10 })
  @ApiQuery({
    name: 'sortBy',
    required: false,
    enum: SourceSortBy,
  })
  @ApiQuery({
    name: 'sortOrder',
    required: false,
    enum: SourceSortOrder,
  })
  @ApiOkResponse({
    description: 'Paginated source records.',
    schema: {
      type: 'object',
      required: ['items', 'page', 'limit', 'total', 'totalPages'],
      properties: {
        items: {
          type: 'array',
          items: { $ref: getSchemaPath(SourceResponseDto) },
        },
        page: { type: 'integer', example: 1 },
        limit: { type: 'integer', example: 10 },
        total: { type: 'integer', example: 0 },
        totalPages: { type: 'integer', example: 0 },
      },
    },
  })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiForbiddenResponse({
    type: ErrorResponseDto,
    description: 'Insufficient permissions.',
  })
  findAll(@Query() query: SourcesQueryDto): Promise<PaginatedSources> {
    return this.sourcesService.findAll(query);
  }

  @Get(':id')
  @Roles(RoleName.Admin, RoleName.Editor, RoleName.Viewer)
  @ApiOperation({ summary: 'Get a source by ID' })
  @ApiParam({
    name: 'id',
    type: String,
    example: '1',
    description: 'Positive BIGINT source identifier',
  })
  @ApiOkResponse({ type: SourceResponseDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  findOne(
    @Param('id', PositiveBigIntPipe) id: string,
  ): Promise<SourceResponseDto> {
    return this.sourcesService.findOne(id);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @Roles(RoleName.Admin, RoleName.Editor)
  @ApiOperation({ summary: 'Create a source' })
  @ApiBody({ type: CreateSourceDto })
  @ApiCreatedResponse({ type: SourceResponseDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiForbiddenResponse({ type: ErrorResponseDto })
  create(
    @Body() dto: CreateSourceDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<SourceResponseDto> {
    return this.sourcesService.create(dto, user.sub);
  }

  @Patch(':id')
  @Roles(RoleName.Admin, RoleName.Editor)
  @ApiOperation({ summary: 'Update a source' })
  @ApiParam({
    name: 'id',
    type: String,
    example: '1',
    description: 'Positive BIGINT source identifier',
  })
  @ApiBody({ type: UpdateSourceDto })
  @ApiOkResponse({ type: SourceResponseDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiForbiddenResponse({ type: ErrorResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  update(
    @Param('id', PositiveBigIntPipe) id: string,
    @Body() dto: UpdateSourceDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<SourceResponseDto> {
    return this.sourcesService.update(id, dto, user.sub);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Roles(RoleName.Admin)
  @ApiOperation({ summary: 'Delete an unreferenced source' })
  @ApiParam({
    name: 'id',
    type: String,
    example: '1',
    description: 'Positive BIGINT source identifier',
  })
  @ApiNoContentResponse({ description: 'Source deleted.' })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiForbiddenResponse({ type: ErrorResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'Source is referenced by existing records.',
  })
  remove(
    @Param('id', PositiveBigIntPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<void> {
    return this.sourcesService.remove(id, user.sub);
  }
}
