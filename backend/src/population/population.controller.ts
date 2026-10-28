import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseEnumPipe,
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
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { RoleName } from '../identity/entities/role.entity';
import { PositiveBigIntPipe } from '../common/pipes/positive-bigint.pipe';
import { ErrorResponseDto } from '../common/dto/api-response.dto';
import { VerificationStatus } from '../verification/verification-workflow';

import { CreatePopulationRecordDto } from './dto/create-population-record.dto';
import { PopulationRecordResponseDto } from './dto/population-record-response.dto';
import { PopulationService } from './population.service';

@ApiTags('population')
@ApiBearerAuth()
@Controller('villages/:villageId/population')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiUnauthorizedResponse({
  type: ErrorResponseDto,
  description: 'Authentication required.',
})
export class PopulationController {
  constructor(private readonly populationService: PopulationService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @Roles(RoleName.Admin, RoleName.Editor)
  @ApiOperation({
    summary: 'Add a population record for a village',
  })
  @ApiParam({
    name: 'villageId',
    type: String,
    example: '1',
    description: 'Positive BIGINT village identifier',
  })
  @ApiBody({ type: CreatePopulationRecordDto })
  @ApiCreatedResponse({ type: PopulationRecordResponseDto })
  @ApiBadRequestResponse({
    type: ErrorResponseDto,
    description: 'Invalid input data or village ID.',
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
    description: 'Duplicate village, year, and source.',
  })
  create(
    @Param('villageId', PositiveBigIntPipe) villageId: string,
    @Body() dto: CreatePopulationRecordDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<PopulationRecordResponseDto> {
    return this.populationService.create(villageId, dto, user.sub);
  }

  @Get()
  @Roles(RoleName.Admin, RoleName.Editor, RoleName.Viewer)
  @ApiOperation({
    summary: 'Get population history for a village',
    description:
      'Returns all records by default. Optionally filter by verification status.',
  })
  @ApiParam({
    name: 'villageId',
    type: String,
    example: '1',
    description: 'Positive BIGINT village identifier',
  })
  @ApiQuery({
    name: 'status',
    required: false,
    enum: VerificationStatus,
    description: 'Optional verification status filter',
  })
  @ApiOkResponse({
    type: PopulationRecordResponseDto,
    isArray: true,
  })
  @ApiBadRequestResponse({
    type: ErrorResponseDto,
    description: 'Invalid village ID or verification status.',
  })
  @ApiNotFoundResponse({
    type: ErrorResponseDto,
    description: 'Village does not exist.',
  })
  findByVillage(
    @Param('villageId', PositiveBigIntPipe) villageId: string,
    @Query('status', new ParseEnumPipe(VerificationStatus, { optional: true }))
    status?: VerificationStatus,
  ): Promise<PopulationRecordResponseDto[]> {
    return this.populationService.findByVillage(villageId, status);
  }
}
