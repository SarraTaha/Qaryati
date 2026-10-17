import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import type { PublicUser } from '../auth/auth.types';
import type { PaginatedUsersResponseDto } from '../common/dto/api-response.dto';
import type { ListUsersQueryDto } from './dto/list-users-query.dto';
import { AuditAction, AuditLog } from './entities/audit-log.entity';
import { Role, RoleName } from './entities/role.entity';
import { UserRole } from './entities/user-role.entity';
import { User } from './entities/user.entity';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
    @InjectRepository(Role)
    private readonly rolesRepository: Repository<Role>,
    private readonly dataSource: DataSource,
  ) {}

  async findAll(query: ListUsersQueryDto): Promise<PaginatedUsersResponseDto> {
    const builder = this.usersRepository
      .createQueryBuilder('user')
      .leftJoinAndSelect('user.userRoles', 'userRole')
      .leftJoinAndSelect('userRole.role', 'role')
      .orderBy('user.createdAt', 'DESC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit);

    const search = query.search?.trim();
    if (search) {
      builder.andWhere(
        '(user.email ILIKE :search OR user.fullName ILIKE :search)',
        { search: `%${search}%` },
      );
    }
    if (query.isActive !== undefined) {
      builder.andWhere('user.isActive = :isActive', {
        isActive: query.isActive,
      });
    }
    if (query.role) {
      builder.andWhere(
        `EXISTS (
          SELECT 1 FROM user_roles filtered_user_role
          JOIN roles filtered_role ON filtered_role.id = filtered_user_role.role_id
          WHERE filtered_user_role.user_id = user.id AND filtered_role.name = :role
        )`,
        { role: query.role },
      );
    }

    const [users, total] = await builder.getManyAndCount();
    return {
      data: users.map((user) => this.toPublicUser(user)),
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.ceil(total / query.limit),
      },
    };
  }

  async setStatus(
    targetUserId: string,
    isActive: boolean,
    actorUserId: string,
  ): Promise<PublicUser> {
    if (targetUserId === actorUserId && !isActive) {
      throw new BadRequestException(
        'Administrators cannot deactivate themselves',
      );
    }
    await this.dataSource.transaction(async (manager) => {
      const user = await manager.findOneBy(User, { id: targetUserId });
      if (!user) throw new NotFoundException('User not found');
      const previousIsActive = user.isActive;
      user.isActive = isActive;
      await manager.save(User, user);
      if (previousIsActive !== isActive) {
        await manager.save(
          AuditLog,
          manager.create(AuditLog, {
            actorUserId,
            targetUserId,
            action: AuditAction.UserStatusChanged,
            details: { from: previousIsActive, to: isActive },
          }),
        );
      }
    });
    return this.toPublicUser(await this.findUserOrFail(targetUserId));
  }

  async assignRole(
    targetUserId: string,
    roleName: RoleName,
    actorUserId: string,
  ): Promise<PublicUser> {
    await this.dataSource.transaction(async (manager) => {
      const user = await manager.findOneBy(User, { id: targetUserId });
      const role = await manager.findOneBy(Role, { name: roleName });
      if (!user || !role) {
        throw new NotFoundException('User or role not found');
      }
      const existing = await manager.findOneBy(UserRole, {
        userId: targetUserId,
        roleId: role.id,
      });
      if (!existing) {
        await manager.save(
          UserRole,
          manager.create(UserRole, {
            userId: targetUserId,
            roleId: role.id,
            assignedById: actorUserId,
          }),
        );
        await manager.save(
          AuditLog,
          manager.create(AuditLog, {
            actorUserId,
            targetUserId,
            action: AuditAction.UserRoleAssigned,
            details: { role: roleName },
          }),
        );
      }
    });
    return this.findUserOrFail(targetUserId).then((user) =>
      this.toPublicUser(user),
    );
  }

  async removeRole(
    targetUserId: string,
    roleName: RoleName,
    actorUserId: string,
  ): Promise<PublicUser> {
    const role = await this.rolesRepository.findOneBy({ name: roleName });
    if (!role) {
      throw new NotFoundException('Role not found');
    }
    if (targetUserId === actorUserId && roleName === RoleName.Admin) {
      throw new BadRequestException(
        'Administrators cannot remove their own admin role',
      );
    }
    await this.dataSource.transaction(async (manager) => {
      const user = await manager.findOneBy(User, { id: targetUserId });
      if (!user) throw new NotFoundException('User not found');
      const result = await manager.delete(UserRole, {
        userId: targetUserId,
        roleId: role.id,
      });
      if (result.affected) {
        await manager.save(
          AuditLog,
          manager.create(AuditLog, {
            actorUserId,
            targetUserId,
            action: AuditAction.UserRoleRemoved,
            details: { role: roleName },
          }),
        );
      }
    });
    return this.findUserOrFail(targetUserId).then((user) =>
      this.toPublicUser(user),
    );
  }

  private async findUserOrFail(userId: string): Promise<User> {
    const user = await this.usersRepository.findOne({
      where: { id: userId },
      relations: { userRoles: { role: true } },
    });
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return user;
  }

  private toPublicUser(user: User): PublicUser {
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      roles: user.userRoles.map((userRole) => userRole.role.name),
      isActive: user.isActive,
    };
  }
}
