import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { RoleName } from '../identity/entities/role.entity';
import { PositiveBigIntPipe } from '../common/pipes/positive-bigint.pipe';
import { CreateEconomicActivityDto } from './dto/create-economic-activity.dto';
import { EconomicActivity } from './entities/economic-activity.entity';
import { EconomyService } from './economy.service';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';

@ApiTags('economy')
@ApiBearerAuth()
@Controller('villages/:villageId/economic-activities')
@UseGuards(JwtAuthGuard, RolesGuard)
export class EconomyController {
  constructor(private readonly economyService: EconomyService) {}

  @Post()
  @Roles(RoleName.Admin, RoleName.Editor)
  @ApiOperation({ summary: 'Create an economic activity for a village' })
  @ApiParam({ name: 'villageId', example: '1' })
  @ApiResponse({ status: 201, description: 'Economic activity created' })
  @ApiResponse({ status: 400, description: 'Invalid request data' })
  @ApiResponse({ status: 404, description: 'Village not found' })
  create(
    @Param('villageId', PositiveBigIntPipe) villageId: string,
    @Body() dto: CreateEconomicActivityDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<EconomicActivity> {
    return this.economyService.create(villageId, dto, user.sub);
  }

  @Get()
  @Roles(RoleName.Admin, RoleName.Editor, RoleName.Viewer)
  @ApiOperation({ summary: 'List economic activities for a village' })
  @ApiParam({ name: 'villageId', example: '1' })
  @ApiResponse({ status: 200, description: 'Economic activities retrieved' })
  @ApiResponse({ status: 404, description: 'Village not found' })
  findByVillage(
    @Param('villageId', PositiveBigIntPipe) villageId: string,
  ): Promise<EconomicActivity[]> {
    return this.economyService.findByVillage(villageId);
  }
}
