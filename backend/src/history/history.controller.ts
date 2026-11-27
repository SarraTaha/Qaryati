import { Body, Controller, Get, Param, Put, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { RoleName } from '../identity/entities/role.entity';
import { PositiveBigIntPipe } from '../common/pipes/positive-bigint.pipe';
import { ErrorResponseDto } from '../common/dto/api-response.dto';
import { HistoryService } from './history.service';
import { VillageHistory } from './entities/village-history.entity';
import { UpsertVillageHistoryDto } from './dto/upsert-village-history.dto';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
@ApiTags('history')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiUnauthorizedResponse({ type: ErrorResponseDto })
@Controller('villages/:villageId/history')
export class HistoryController {
  constructor(private readonly service: HistoryService) {}
  @Get()
  @Roles(RoleName.Admin, RoleName.Editor, RoleName.Viewer)
  @ApiOperation({
    summary: 'Read sourced village history (404 when not yet recorded)',
  })
  @ApiOkResponse({ type: VillageHistory })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  get(
    @Param('villageId', PositiveBigIntPipe) id: string,
  ): Promise<VillageHistory> {
    return this.service.get(id);
  }
  @Put()
  @Roles(RoleName.Admin, RoleName.Editor)
  @ApiOperation({
    summary:
      'Create village historical overview (409 if already recorded; no silent replacement)',
  })
  @ApiOkResponse({ type: VillageHistory })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({ type: ErrorResponseDto })
  @ApiForbiddenResponse({ type: ErrorResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  put(
    @Param('villageId', PositiveBigIntPipe) id: string,
    @Body() dto: UpsertVillageHistoryDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<VillageHistory> {
    return this.service.put(id, dto, user.sub);
  }
}
