import type { RoleName } from '../identity/entities/role.entity';

export interface AccessTokenPayload {
  sub: string;
  email: string;
  roles: RoleName[];
}

export type AuthenticatedUser = AccessTokenPayload;

export interface PublicUser {
  id: string;
  email: string;
  fullName: string;
  roles: RoleName[];
  isActive: boolean;
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  user: PublicUser;
}
