import {
  Body,
  Controller,
  Get,
  Param,
  ParseEnumPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBadRequestResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { RoleName } from '../identity/entities/role.entity';
import { VerificationStatus } from '../verification/verification-workflow';
import { PositiveBigIntPipe } from '../common/pipes/positive-bigint.pipe';
import { ErrorResponseDto } from '../common/dto/api-response.dto';
import { HeritageService } from './heritage.service';
import { CreateCulturalHeritageDto } from './dto/create-heritage.dto';
import { CulturalHeritage } from './entities/heritage.entity';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';

@ApiTags('heritage')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiUnauthorizedResponse({ type: ErrorResponseDto })
@Controller('villages/:villageId/heritage')
export class HeritageController {
  constructor(private readonly service: HeritageService) {}

  @Post()
  @Roles(RoleName.Admin, RoleName.Editor)
  @ApiOperation({ summary: 'Add a culturalheritage record for a village' })
  @ApiCreatedResponse({ type: CulturalHeritage })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiForbiddenResponse({ type: ErrorResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  create(
    @Param('villageId', PositiveBigIntPipe) villageId: string,
    @Body() dto: CreateCulturalHeritageDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<CulturalHeritage> {
    return this.service.create(villageId, dto, user.sub);
  }

  @Get()
  @ApiQuery({ name: 'status', required: false, enum: VerificationStatus })
  @Roles(RoleName.Admin, RoleName.Editor, RoleName.Viewer)
  @ApiOperation({ summary: 'List village heritage records' })
  @ApiOkResponse({ type: CulturalHeritage, isArray: true })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  list(
    @Param('villageId', PositiveBigIntPipe) villageId: string,
    @Query('status', new ParseEnumPipe(VerificationStatus, { optional: true }))
    status?: VerificationStatus,
  ): Promise<CulturalHeritage[]> {
    return this.service.list(villageId, status);
  }
}
