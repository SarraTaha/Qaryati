import { ROLES_KEY } from '../auth/roles.decorator';
import { RoleName } from '../identity/entities/role.entity';
import { EconomyController } from './economy.controller';

describe('EconomyController authorization metadata', () => {
  const rolesOf = (method: 'create' | 'findByVillage'): RoleName[] => {
    const handler: unknown = Object.getOwnPropertyDescriptor(
      EconomyController.prototype,
      method,
    )?.value;

    return Reflect.getMetadata(ROLES_KEY, handler as object) as RoleName[];
  };

  it('allows only ADMIN and EDITOR to create economic activities', () => {
    expect(rolesOf('create')).toEqual([RoleName.Admin, RoleName.Editor]);
  });

  it('allows ADMIN, EDITOR and VIEWER to read economic activities', () => {
    expect(rolesOf('findByVillage')).toEqual([
      RoleName.Admin,
      RoleName.Editor,
      RoleName.Viewer,
    ]);
  });
});
