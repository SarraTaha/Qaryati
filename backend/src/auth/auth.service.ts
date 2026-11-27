import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import * as argon2 from 'argon2';
import { createHash, randomBytes } from 'node:crypto';
import { DataSource, IsNull, QueryFailedError, Repository } from 'typeorm';
import { Role, RoleName } from '../identity/entities/role.entity';
import { UserRole } from '../identity/entities/user-role.entity';
import { User } from '../identity/entities/user.entity';
import type {
  AccessTokenPayload,
  AuthResponse,
  PublicUser,
} from './auth.types';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { RefreshToken } from './entities/refresh-token.entity';

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
    @InjectRepository(Role)
    private readonly rolesRepository: Repository<Role>,
    @InjectRepository(RefreshToken)
    private readonly refreshTokensRepository: Repository<RefreshToken>,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly dataSource: DataSource,
  ) {}

  async register(dto: RegisterDto): Promise<AuthResponse> {
    const email = dto.email.trim().toLowerCase();
    const existingUser = await this.usersRepository
      .createQueryBuilder('user')
      .where('lower(user.email) = :email', { email })
      .getOne();
    if (existingUser) {
      throw new ConflictException('An account with this email already exists');
    }

    const passwordHash = await argon2.hash(dto.password, {
      type: argon2.argon2id,
    });

    try {
      return await this.dataSource.transaction(async (manager) => {
        const viewerRole = await manager.findOneByOrFail(Role, {
          name: RoleName.Viewer,
        });
        const user = await manager.save(
          User,
          manager.create(User, {
            email,
            fullName: dto.fullName.trim(),
            passwordHash,
          }),
        );
        await manager.save(
          UserRole,
          manager.create(UserRole, {
            userId: user.id,
            roleId: viewerRole.id,
          }),
        );
        return this.issueSession(user, [RoleName.Viewer], manager);
      });
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        (error.driverError as { code?: string; constraint?: string }).code ===
          '23505' &&
        (error.driverError as { constraint?: string }).constraint ===
          'uq_users_email_ci'
      ) {
        throw new ConflictException(
          'An account with this email already exists',
        );
      }
      throw error;
    }
  }

  async login(dto: LoginDto): Promise<AuthResponse> {
    const email = dto.email.trim().toLowerCase();
    const user = await this.findUserWithRolesByEmail(email);
    if (!user || !user.isActive) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const passwordMatches = await argon2.verify(
      user.passwordHash,
      dto.password,
    );
    if (!passwordMatches) {
      throw new UnauthorizedException('Invalid email or password');
    }

    return this.issueSession(user, this.getRoleNames(user));
  }

  async refresh(rawToken: string): Promise<AuthResponse> {
    const tokenHash = this.hashRefreshToken(rawToken);
    return this.dataSource.transaction(async (manager) => {
      const storedToken = await manager.findOne(RefreshToken, {
        where: { tokenHash },
        relations: { user: { userRoles: { role: true } } },
      });
      if (
        !storedToken ||
        storedToken.revokedAt ||
        storedToken.expiresAt <= new Date() ||
        !storedToken.user.isActive
      ) {
        throw new UnauthorizedException('Invalid or expired refresh token');
      }

      storedToken.revokedAt = new Date();
      const response = await this.issueSession(
        storedToken.user,
        this.getRoleNames(storedToken.user),
        manager,
      );
      const replacementHash = this.hashRefreshToken(response.refreshToken);
      const replacement = await manager.findOneByOrFail(RefreshToken, {
        tokenHash: replacementHash,
      });
      storedToken.replacedByTokenId = replacement.id;
      await manager.save(RefreshToken, storedToken);
      return response;
    });
  }

  async logout(rawToken: string): Promise<void> {
    await this.refreshTokensRepository.update(
      { tokenHash: this.hashRefreshToken(rawToken), revokedAt: IsNull() },
      { revokedAt: new Date() },
    );
  }

  async getProfile(userId: string): Promise<PublicUser> {
    const user = await this.usersRepository.findOne({
      where: { id: userId, isActive: true },
      relations: { userRoles: { role: true } },
    });
    if (!user) {
      throw new UnauthorizedException('User is unavailable');
    }
    return this.toPublicUser(user, this.getRoleNames(user));
  }

  private async findUserWithRolesByEmail(email: string): Promise<User | null> {
    return this.usersRepository
      .createQueryBuilder('user')
      .leftJoinAndSelect('user.userRoles', 'userRole')
      .leftJoinAndSelect('userRole.role', 'role')
      .where('lower(user.email) = :email', { email })
      .getOne();
  }

  private async issueSession(
    user: User,
    roles: RoleName[],
    manager = this.dataSource.manager,
  ): Promise<AuthResponse> {
    const payload: AccessTokenPayload = {
      sub: user.id,
      email: user.email,
      roles,
    };
    const accessToken = await this.jwtService.signAsync(payload);
    const refreshToken = randomBytes(64).toString('base64url');
    const ttlDays = this.configService.getOrThrow<number>(
      'REFRESH_TOKEN_TTL_DAYS',
    );
    const expiresAt = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000);
    await manager.save(
      RefreshToken,
      manager.create(RefreshToken, {
        userId: user.id,
        tokenHash: this.hashRefreshToken(refreshToken),
        expiresAt,
      }),
    );
    return {
      accessToken,
      refreshToken,
      tokenType: 'Bearer',
      user: this.toPublicUser(user, roles),
    };
  }

  private hashRefreshToken(rawToken: string): string {
    return createHash('sha256').update(rawToken).digest('hex');
  }

  private getRoleNames(user: User): RoleName[] {
    return user.userRoles?.map((userRole) => userRole.role.name) ?? [];
  }

  private toPublicUser(user: User, roles: RoleName[]): PublicUser {
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      roles,
      isActive: user.isActive,
    };
  }
}
