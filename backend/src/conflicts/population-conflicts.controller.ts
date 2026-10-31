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
  ApiBearerAuth,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { PositiveBigIntPipe } from '../common/pipes/positive-bigint.pipe';
import { RoleName } from '../identity/entities/role.entity';
import { ResolvePopulationConflictDto } from './dto/resolve-population-conflict.dto';
import {
  PopulationConflictsService,
  PopulationConflictView,
} from './population-conflicts.service';

@ApiTags('population-conflicts')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('population-conflicts')
export class PopulationConflictsController {
  constructor(private readonly conflicts: PopulationConflictsService) {}

  @Get()
  @Roles(RoleName.Admin, RoleName.Editor, RoleName.Viewer)
  @ApiOperation({ summary: 'List unresolved population conflicts' })
  @ApiOkResponse({
    description: 'Unresolved conflict groups with their claims.',
  })
  list(): Promise<PopulationConflictView[]> {
    return this.conflicts.listUnresolved();
  }

  @Get(':id')
  @Roles(RoleName.Admin, RoleName.Editor, RoleName.Viewer)
  @ApiOperation({
    summary: 'Retrieve a population conflict and all preserved claims',
  })
  @ApiOkResponse({ description: 'Conflict details.' })
  @ApiNotFoundResponse({ description: 'Conflict not found.' })
  findOne(
    @Param('id', PositiveBigIntPipe) id: string,
  ): Promise<PopulationConflictView> {
    return this.conflicts.findOne(id);
  }

  @Post(':id/resolve')
  @HttpCode(HttpStatus.OK)
  @Roles(RoleName.Admin)
  @ApiOperation({
    summary: 'Resolve a population conflict by accepting one claim',
  })
  @ApiOkResponse({ description: 'Resolved conflict.' })
  @ApiForbiddenResponse({ description: 'ADMIN role required.' })
  @ApiNotFoundResponse({ description: 'Conflict not found.' })
  @ApiConflictResponse({ description: 'Conflict was already resolved.' })
  resolve(
    @Param('id', PositiveBigIntPipe) id: string,
    @Body() dto: ResolvePopulationConflictDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<PopulationConflictView> {
    return this.conflicts.resolve(id, dto, user.sub);
  }
}
