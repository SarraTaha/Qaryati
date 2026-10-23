import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateVillageDto } from './create-village.dto';
import { UpdateVillageDto } from './update-village.dto';

/** Same options as the global ValidationPipe in main.ts. */
async function errorsFor<T extends object>(
  cls: new () => T,
  payload: Record<string, unknown>,
): Promise<string[]> {
  const instance = plainToInstance(cls, payload);
  const errors = await validate(instance, {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  return errors.flatMap((error) => Object.values(error.constraints ?? {}));
}

const valid = { nameAr: 'بيت أمر', governorateId: '11' };

describe('CreateVillageDto', () => {
  it('accepts the minimal payload', async () => {
    expect(await errorsFor(CreateVillageDto, valid)).toEqual([]);
  });

  it('accepts a full payload', async () => {
    const errors = await errorsFor(CreateVillageDto, {
      ...valid,
      nameEn: 'Beit Ummar',
      latitude: '31.6204',
      longitude: '35.1171',
      locationDescription: 'North of Hebron',
    });
    expect(errors).toEqual([]);
  });

  it('accepts JSON-number coordinates and converts them to strings', async () => {
    const instance = plainToInstance(CreateVillageDto, {
      ...valid,
      latitude: 31.6204,
      longitude: 35.1171,
    });
    expect(instance.latitude).toBe('31.6204');
    expect(instance.longitude).toBe('35.1171');
    expect(await validate(instance)).toHaveLength(0);
  });

  it('trims names', () => {
    const instance = plainToInstance(CreateVillageDto, {
      ...valid,
      nameAr: '  بيت أمر  ',
    });
    expect(instance.nameAr).toBe('بيت أمر');
  });

  it('requires nameAr', async () => {
    const errors = await errorsFor(CreateVillageDto, { governorateId: '11' });
    expect(errors.join()).toContain('nameAr');
  });

  it('rejects a blank nameAr', async () => {
    const errors = await errorsFor(CreateVillageDto, {
      ...valid,
      nameAr: '   ',
    });
    expect(errors).toContain('nameAr must be between 1 and 150 characters');
  });

  it('requires governorateId', async () => {
    const errors = await errorsFor(CreateVillageDto, { nameAr: 'x' });
    expect(errors.join()).toContain('governorateId');
  });

  it.each([11, '0', '-1', '1.5', 'abc', '9223372036854775808'])(
    'rejects governorateId %p',
    async (governorateId) => {
      const errors = await errorsFor(CreateVillageDto, {
        ...valid,
        governorateId,
      });
      expect(errors.join()).toContain('governorateId must be a positive');
    },
  );

  it('rejects latitude without longitude', async () => {
    const errors = await errorsFor(CreateVillageDto, {
      ...valid,
      latitude: '31.6',
    });
    expect(errors).toContain(
      'latitude and longitude must be provided together',
    );
  });

  it('rejects longitude without latitude', async () => {
    const errors = await errorsFor(CreateVillageDto, {
      ...valid,
      longitude: '35.1',
    });
    expect(errors).toContain(
      'latitude and longitude must be provided together',
    );
  });

  it.each([
    ['91', '35'],
    ['-91', '35'],
    ['31', '181'],
    ['31', '-181'],
    ['31.1234567', '35'],
    ['abc', '35'],
  ])('rejects coordinates %p, %p', async (latitude, longitude) => {
    const errors = await errorsFor(CreateVillageDto, {
      ...valid,
      latitude,
      longitude,
    });
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.join()).toMatch(/must be a decimal between/);
  });

  it('rejects unknown properties', async () => {
    const errors = await errorsFor(CreateVillageDto, { ...valid, foo: 1 });
    expect(errors).toContain('property foo should not exist');
  });
});

describe('UpdateVillageDto', () => {
  it('accepts an empty payload', async () => {
    expect(await errorsFor(UpdateVillageDto, {})).toEqual([]);
  });

  it('still requires coordinates to be updated together', async () => {
    const errors = await errorsFor(UpdateVillageDto, { latitude: '31.6' });
    expect(errors).toContain(
      'latitude and longitude must be provided together',
    );
  });
});

describe('UpdateVillageDto (other rules)', () => {
  it('accepts a valid coordinate pair', async () => {
    const errors = await errorsFor(UpdateVillageDto, {
      latitude: '31.6',
      longitude: '35.1',
    });
    expect(errors).toEqual([]);
  });

  it('keeps the other fields optional but validated', async () => {
    expect(await errorsFor(UpdateVillageDto, { nameEn: 'Beit Ummar' })).toEqual(
      [],
    );
    const errors = await errorsFor(UpdateVillageDto, { governorateId: 'abc' });
    expect(errors.join()).toContain('governorateId must be a positive');
  });
});
