import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseEnumPipe,
  Patch,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { AuthenticatedUser, PublicUser } from '../auth/auth.types';
import {
  ErrorResponseDto,
  PaginatedUsersResponseDto,
  PublicUserResponseDto,
} from '../common/dto/api-response.dto';
import { PositiveBigIntPipe } from '../common/pipes/positive-bigint.pipe';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { UpdateUserStatusDto } from './dto/update-user-status.dto';
import { ListUsersQueryDto } from './dto/list-users-query.dto';
import { RoleName } from './entities/role.entity';
import { UsersService } from './users.service';

@ApiTags('users')
@ApiBearerAuth()
@Controller('users')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(RoleName.Admin)
@ApiUnauthorizedResponse({
  type: ErrorResponseDto,
  description: 'Missing, invalid, or disabled access token.',
})
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @ApiOperation({ summary: 'List users (admin only)' })
  @ApiOkResponse({ type: PaginatedUsersResponseDto })
  @ApiForbiddenResponse({
    type: ErrorResponseDto,
    description: 'Administrator role required.',
  })
  findAll(
    @Query() query: ListUsersQueryDto,
  ): Promise<PaginatedUsersResponseDto> {
    return this.usersService.findAll(query);
  }

  @Patch(':id/status')
  @ApiOperation({ summary: 'Activate or deactivate a user (admin only)' })
  @ApiOkResponse({ type: PublicUserResponseDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  setStatus(
    @Param('id', PositiveBigIntPipe) id: string,
    @Body() dto: UpdateUserStatusDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<PublicUser> {
    return this.usersService.setStatus(id, dto.isActive, actor.sub);
  }

  @Put(':id/roles/:role')
  @ApiOperation({ summary: 'Assign a role to a user (admin only)' })
  @ApiOkResponse({ type: PublicUserResponseDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  assignRole(
    @Param('id', PositiveBigIntPipe) id: string,
    @Param('role', new ParseEnumPipe(RoleName)) role: RoleName,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<PublicUser> {
    return this.usersService.assignRole(id, role, actor.sub);
  }

  @Delete(':id/roles/:role')
  @ApiOperation({ summary: 'Remove a role from a user (admin only)' })
  @ApiOkResponse({ type: PublicUserResponseDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  removeRole(
    @Param('id', PositiveBigIntPipe) id: string,
    @Param('role', new ParseEnumPipe(RoleName)) role: RoleName,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<PublicUser> {
    return this.usersService.removeRole(id, role, actor.sub);
  }
}
