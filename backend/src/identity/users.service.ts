import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import type { PublicUser } from '../auth/auth.types';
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
    @InjectRepository(UserRole)
    private readonly userRolesRepository: Repository<UserRole>,
    private readonly dataSource: DataSource,
  ) {}

  async findAll(): Promise<PublicUser[]> {
    const users = await this.usersRepository.find({
      relations: { userRoles: { role: true } },
      order: { createdAt: 'DESC' },
    });
    return users.map((user) => this.toPublicUser(user));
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
    const user = await this.findUserOrFail(targetUserId);
    user.isActive = isActive;
    await this.usersRepository.save(user);
    return this.toPublicUser(user);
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
    await this.userRolesRepository.delete({
      userId: targetUserId,
      roleId: role.id,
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
    };
  }
}
