import { ROLES_KEY } from '../auth/roles.decorator';
import { RoleName } from '../identity/entities/role.entity';
import { FacilitiesController } from './facilities.controller';

describe('FacilitiesController authorization metadata', () => {
  const rolesOf = (method: 'create' | 'findByVillage'): RoleName[] => {
    const handler: unknown = Object.getOwnPropertyDescriptor(
      FacilitiesController.prototype,
      method,
    )?.value;

    return Reflect.getMetadata(ROLES_KEY, handler as object) as RoleName[];
  };

  it('allows only ADMIN and EDITOR to create community facilities', () => {
    expect(rolesOf('create')).toEqual([RoleName.Admin, RoleName.Editor]);
  });

  it('allows ADMIN, EDITOR and VIEWER to read community facilities', () => {
    expect(rolesOf('findByVillage')).toEqual([
      RoleName.Admin,
      RoleName.Editor,
      RoleName.Viewer,
    ]);
  });
});
