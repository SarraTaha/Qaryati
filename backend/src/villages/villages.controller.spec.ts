import { ROLES_KEY } from '../auth/roles.decorator';
import { RoleName } from '../identity/entities/role.entity';
import { VillagesController } from './villages.controller';

/**
 * Authorization policy lives in decorators, so these tests read the metadata
 * that RolesGuard uses at runtime.
 */
describe('VillagesController authorization metadata', () => {
  const rolesOf = (method: 'create' | 'findAll' | 'findOne'): RoleName[] => {
    const handler: unknown = Object.getOwnPropertyDescriptor(
      VillagesController.prototype,
      method,
    )?.value;
    return Reflect.getMetadata(ROLES_KEY, handler as object) as RoleName[];
  };

  it('allows only ADMIN and EDITOR to create', () => {
    expect(rolesOf('create')).toEqual([RoleName.Admin, RoleName.Editor]);
  });

  it('allows ADMIN, EDITOR and VIEWER to read', () => {
    const readers = [RoleName.Admin, RoleName.Editor, RoleName.Viewer];
    expect(rolesOf('findAll')).toEqual(readers);
    expect(rolesOf('findOne')).toEqual(readers);
  });
});
