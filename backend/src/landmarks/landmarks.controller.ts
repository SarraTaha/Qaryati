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
import { LandmarksService } from './landmarks.service';
import { CreateLandmarkDto } from './dto/create-landmarks.dto';
import { Landmark } from './entities/landmarks.entity';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';

@ApiTags('landmarks')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiUnauthorizedResponse({ type: ErrorResponseDto })
@Controller('villages/:villageId/landmarks')
export class LandmarksController {
  constructor(private readonly service: LandmarksService) {}

  @Post()
  @Roles(RoleName.Admin, RoleName.Editor)
  @ApiOperation({ summary: 'Add a landmark record for a village' })
  @ApiCreatedResponse({ type: Landmark })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiForbiddenResponse({ type: ErrorResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  create(
    @Param('villageId', PositiveBigIntPipe) villageId: string,
    @Body() dto: CreateLandmarkDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<Landmark> {
    return this.service.create(villageId, dto, user.sub);
  }

  @Get()
  @ApiQuery({ name: 'status', required: false, enum: VerificationStatus })
  @Roles(RoleName.Admin, RoleName.Editor, RoleName.Viewer)
  @ApiOperation({ summary: 'List village landmarks records' })
  @ApiOkResponse({ type: Landmark, isArray: true })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  list(
    @Param('villageId', PositiveBigIntPipe) villageId: string,
    @Query('status', new ParseEnumPipe(VerificationStatus, { optional: true }))
    status?: VerificationStatus,
  ): Promise<Landmark[]> {
    return this.service.list(villageId, status);
  }
}
