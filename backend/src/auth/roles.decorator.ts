import { SetMetadata } from '@nestjs/common';
import type { RoleName } from '../identity/entities/role.entity';

export const ROLES_KEY = 'roles';
export const Roles = (...roles: RoleName[]): MethodDecorator & ClassDecorator =>
  SetMetadata(ROLES_KEY, roles);
