import 'reflect-metadata';
import { validate } from 'class-validator';
import { CreateCommunityFacilityDto } from './create-community-facility.dto';
import { FacilityType } from '../entities/community-facility.entity';

describe('CreateCommunityFacilityDto', () => {
  const validDto = {
    nameAr: 'مدرسة القرية',
    facilityType: FacilityType.SCHOOL,
    latitude: '31.500000',
    longitude: '35.250000',
  };

  const validateData = (data: Record<string, unknown>) =>
    validate(Object.assign(new CreateCommunityFacilityDto(), data));

  it('accepts valid facility data', async () => {
    await expect(validateData(validDto)).resolves.toHaveLength(0);
  });

  it('accepts omitted optional fields', async () => {
    await expect(
      validateData({
        nameAr: 'مكتبة القرية',
        facilityType: FacilityType.LIBRARY,
      }),
    ).resolves.toHaveLength(0);
  });

  it('rejects an empty Arabic name', async () => {
    const errors = await validateData({ ...validDto, nameAr: '' });

    expect(errors.some((error) => error.property === 'nameAr')).toBe(true);
  });

  it('rejects an Arabic name containing only spaces', async () => {
    const errors = await validateData({ ...validDto, nameAr: '   ' });

    expect(errors.some((error) => error.property === 'nameAr')).toBe(true);
  });

  it('rejects a missing Arabic name', async () => {
    const errors = await validateData({
      facilityType: FacilityType.SCHOOL,
    });

    expect(errors.some((error) => error.property === 'nameAr')).toBe(true);
  });

  it('rejects an invalid facility type', async () => {
    const errors = await validateData({
      ...validDto,
      facilityType: 'INVALID_TYPE',
    });

    expect(errors.some((error) => error.property === 'facilityType')).toBe(
      true,
    );
  });

  it('rejects a missing facility type', async () => {
    const errors = await validateData({ nameAr: 'مدرسة القرية' });

    expect(errors.some((error) => error.property === 'facilityType')).toBe(
      true,
    );
  });

  it('rejects latitude with more than six decimal places', async () => {
    const errors = await validateData({
      ...validDto,
      latitude: '31.1234567',
    });

    expect(errors.some((error) => error.property === 'latitude')).toBe(true);
  });

  it('rejects longitude with more than six decimal places', async () => {
    const errors = await validateData({
      ...validDto,
      longitude: '35.1234567',
    });

    expect(errors.some((error) => error.property === 'longitude')).toBe(true);
  });

  it('rejects coordinates supplied as numbers instead of strings', async () => {
    const errors = await validateData({
      ...validDto,
      latitude: 31.5,
      longitude: 35.25,
    });

    expect(errors.some((error) => error.property === 'latitude')).toBe(true);
    expect(errors.some((error) => error.property === 'longitude')).toBe(true);
  });

  it('rejects non-numeric coordinate strings', async () => {
    const errors = await validateData({
      ...validDto,
      latitude: 'north',
      longitude: 'east',
    });

    expect(errors.some((error) => error.property === 'latitude')).toBe(true);
    expect(errors.some((error) => error.property === 'longitude')).toBe(true);
  });

  it('rejects Arabic names longer than 500 characters', async () => {
    const errors = await validateData({
      ...validDto,
      nameAr: 'م'.repeat(501),
    });

    expect(errors.some((error) => error.property === 'nameAr')).toBe(true);
  });
});
