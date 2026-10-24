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
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { ErrorResponseDto } from '../common/dto/api-response.dto';
import { PositiveBigIntPipe } from '../common/pipes/positive-bigint.pipe';
import { RoleName } from '../identity/entities/role.entity';

import { CreateVillageRelationshipDto } from './dto/create-village-relationship.dto';
import { VillageRelationshipResponseDto } from './dto/village-relationship-response.dto';
import { VillageRelationshipsService } from './village-relationships.service';

@ApiTags('village-relationships')
@ApiBearerAuth()
@Controller('villages/:villageId/relationships')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiUnauthorizedResponse({
  type: ErrorResponseDto,
  description: 'Missing or invalid access token.',
})
export class VillageRelationshipsController {
  constructor(
    private readonly relationshipsService: VillageRelationshipsService,
  ) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @Roles(RoleName.Admin, RoleName.Editor)
  @ApiOperation({
    summary: 'Add a geographic or administrative village relationship',
    description:
      'Creates a NEARBY or ADMINISTERED_BY relationship. Provide exactly one of relatedVillageId or relatedPlaceName. Requires ADMIN or EDITOR.',
  })
  @ApiParam({
    name: 'villageId',
    type: String,
    example: '1',
    description: 'Positive BIGINT village identifier.',
  })
  @ApiBody({ type: CreateVillageRelationshipDto })
  @ApiCreatedResponse({
    type: VillageRelationshipResponseDto,
    description: 'Relationship created successfully.',
  })
  @ApiBadRequestResponse({
    type: ErrorResponseDto,
    description: 'Invalid ID, request body or relationship target.',
  })
  @ApiForbiddenResponse({
    type: ErrorResponseDto,
    description: 'ADMIN or EDITOR role required.',
  })
  @ApiNotFoundResponse({
    type: ErrorResponseDto,
    description: 'Village or related village does not exist.',
  })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'An equivalent relationship already exists.',
  })
  create(
    @Param('villageId', PositiveBigIntPipe) villageId: string,
    @Body() dto: CreateVillageRelationshipDto,
  ): Promise<VillageRelationshipResponseDto> {
    return this.relationshipsService.create(villageId, dto);
  }

  @Get()
  @Roles(RoleName.Admin, RoleName.Editor, RoleName.Viewer)
  @ApiOperation({
    summary: 'List geographic and administrative relationships for a village',
    description:
      'Returns relationships using a parameterized native PostgreSQL query. Requires ADMIN, EDITOR or VIEWER.',
  })
  @ApiParam({
    name: 'villageId',
    type: String,
    example: '1',
  })
  @ApiOkResponse({
    type: VillageRelationshipResponseDto,
    isArray: true,
    description: 'Village relationships.',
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
  findAll(
    @Param('villageId', PositiveBigIntPipe) villageId: string,
  ): Promise<VillageRelationshipResponseDto[]> {
    return this.relationshipsService.findAll(villageId);
  }
}
