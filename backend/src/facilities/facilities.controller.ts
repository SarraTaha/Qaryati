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
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { RoleName } from '../identity/entities/role.entity';
import { PositiveBigIntPipe } from '../common/pipes/positive-bigint.pipe';
import { CreateCommunityFacilityDto } from './dto/create-community-facility.dto';
import {
  CommunityFacility,
  FacilityType,
} from './entities/community-facility.entity';
import { FacilitiesService } from './facilities.service';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';

@ApiTags('facilities')
@ApiBearerAuth()
@Controller('villages/:villageId/facilities')
@UseGuards(JwtAuthGuard, RolesGuard)
export class FacilitiesController {
  constructor(private readonly facilitiesService: FacilitiesService) {}

  @Post()
  @Roles(RoleName.Admin, RoleName.Editor)
  @ApiOperation({ summary: 'Create a community facility for a village' })
  @ApiParam({ name: 'villageId', type: String, example: '1' })
  @ApiResponse({ status: 201, description: 'Facility created' })
  @ApiResponse({ status: 400, description: 'Invalid request data' })
  @ApiResponse({ status: 404, description: 'Village not found' })
  create(
    @Param('villageId', PositiveBigIntPipe) villageId: string,
    @Body() dto: CreateCommunityFacilityDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<CommunityFacility> {
    return this.facilitiesService.create(villageId, dto, user.sub);
  }

  @Get()
  @Roles(RoleName.Admin, RoleName.Editor, RoleName.Viewer)
  @ApiOperation({ summary: 'List community facilities for a village' })
  @ApiParam({ name: 'villageId', type: String, example: '1' })
  @ApiQuery({
    name: 'type',
    required: false,
    enum: FacilityType,
    description: 'Filter facilities by type',
  })
  @ApiResponse({ status: 200, description: 'Facilities retrieved' })
  @ApiResponse({ status: 400, description: 'Invalid village ID or type' })
  @ApiResponse({ status: 404, description: 'Village not found' })
  findByVillage(
    @Param('villageId', PositiveBigIntPipe) villageId: string,
    @Query('type', new ParseEnumPipe(FacilityType, { optional: true }))
    type?: FacilityType,
  ): Promise<CommunityFacility[]> {
    return this.facilitiesService.findByVillage(villageId, type);
  }
}
