import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseEnumPipe,
  ParseIntPipe,
  Patch,
  Put,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { AuthenticatedUser, PublicUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { UpdateUserStatusDto } from './dto/update-user-status.dto';
import { RoleName } from './entities/role.entity';
import { UsersService } from './users.service';

@ApiTags('users')
@ApiBearerAuth()
@Controller('users')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(RoleName.Admin)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @ApiOperation({ summary: 'List users (admin only)' })
  @ApiOkResponse({ description: 'Users returned without password hashes.' })
  @ApiForbiddenResponse({ description: 'Administrator role required.' })
  findAll(): Promise<PublicUser[]> {
    return this.usersService.findAll();
  }

  @Patch(':id/status')
  @ApiOperation({ summary: 'Activate or deactivate a user (admin only)' })
  setStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateUserStatusDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<PublicUser> {
    return this.usersService.setStatus(String(id), dto.isActive, actor.sub);
  }

  @Put(':id/roles/:role')
  @ApiOperation({ summary: 'Assign a role to a user (admin only)' })
  assignRole(
    @Param('id', ParseIntPipe) id: number,
    @Param('role', new ParseEnumPipe(RoleName)) role: RoleName,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<PublicUser> {
    return this.usersService.assignRole(String(id), role, actor.sub);
  }

  @Delete(':id/roles/:role')
  @ApiOperation({ summary: 'Remove a role from a user (admin only)' })
  removeRole(
    @Param('id', ParseIntPipe) id: number,
    @Param('role', new ParseEnumPipe(RoleName)) role: RoleName,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<PublicUser> {
    return this.usersService.removeRole(String(id), role, actor.sub);
  }
}
