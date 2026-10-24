import 'reflect-metadata';
import { validate } from 'class-validator';
import { CreateEconomicActivityDto } from './create-economic-activity.dto';
import { EconomicActivityType } from '../entities/economic-activity.entity';

describe('CreateEconomicActivityDto', () => {
  const validDto = {
    nameAr: 'صناعة الصابون',
    nameEn: 'Soap making',
    activityType: EconomicActivityType.LOCAL_INDUSTRY,
  };

  it('accepts valid economic activity data', async () => {
    const dto = Object.assign(new CreateEconomicActivityDto(), validDto);

    await expect(validate(dto)).resolves.toHaveLength(0);
  });

  it('rejects an empty Arabic name', async () => {
    const dto = Object.assign(new CreateEconomicActivityDto(), {
      ...validDto,
      nameAr: '',
    });

    const errors = await validate(dto);

    expect(errors.some((error) => error.property === 'nameAr')).toBe(true);
  });

  it('rejects a missing Arabic name', async () => {
    const dto = Object.assign(new CreateEconomicActivityDto(), {
      activityType: EconomicActivityType.TRADE,
    });

    const errors = await validate(dto);

    expect(errors.some((error) => error.property === 'nameAr')).toBe(true);
  });

  it('rejects an Arabic name containing only spaces', async () => {
    const dto = Object.assign(new CreateEconomicActivityDto(), {
      ...validDto,
      nameAr: '   ',
    });

    const errors = await validate(dto);

    expect(errors.some((error) => error.property === 'nameAr')).toBe(true);
  });

  it('rejects an invalid activity type', async () => {
    const dto = Object.assign(new CreateEconomicActivityDto(), {
      ...validDto,
      activityType: 'INVALID_TYPE',
    });

    const errors = await validate(dto);

    expect(errors.some((error) => error.property === 'activityType')).toBe(
      true,
    );
  });

  it('rejects a missing activity type', async () => {
    const dto = Object.assign(new CreateEconomicActivityDto(), {
      nameAr: 'التجارة',
    });

    const errors = await validate(dto);

    expect(errors.some((error) => error.property === 'activityType')).toBe(
      true,
    );
  });

  it('allows omitted optional fields', async () => {
    const dto = Object.assign(new CreateEconomicActivityDto(), {
      nameAr: 'التجارة',
      activityType: EconomicActivityType.TRADE,
    });

    await expect(validate(dto)).resolves.toHaveLength(0);
  });

  it('rejects Arabic names longer than 500 characters', async () => {
    const dto = Object.assign(new CreateEconomicActivityDto(), {
      ...validDto,
      nameAr: 'ص'.repeat(501),
    });

    const errors = await validate(dto);

    expect(errors.some((error) => error.property === 'nameAr')).toBe(true);
  });
});
