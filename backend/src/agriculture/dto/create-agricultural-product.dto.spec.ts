
import 'reflect-metadata';
import { validate } from 'class-validator';
import { CreateAgriculturalProductDto } from './create-agricultural-product.dto';

describe('CreateAgriculturalProductDto', () => {
  const validDto = {
    nameAr: 'زيتون',
    nameEn: 'Olives',
    description: 'إنتاج الزيتون المحلي',
  };

  it('accepts valid agricultural product data', async () => {
    const dto = Object.assign(new CreateAgriculturalProductDto(), validDto);

    await expect(validate(dto)).resolves.toHaveLength(0);
  });

  it('rejects an empty Arabic name', async () => {
    const dto = Object.assign(new CreateAgriculturalProductDto(), {
      ...validDto,
      nameAr: '',
    });

    const errors = await validate(dto);

    expect(errors.some((error) => error.property === 'nameAr')).toBe(true);
  });

  it('rejects a missing Arabic name', async () => {
    const dto = Object.assign(new CreateAgriculturalProductDto(), {
      nameEn: 'Olives',
    });

    const errors = await validate(dto);

    expect(errors.some((error) => error.property === 'nameAr')).toBe(true);
  });

  it('allows omitted optional fields', async () => {
    const dto = Object.assign(new CreateAgriculturalProductDto(), {
      nameAr: 'زيتون',
    });

    await expect(validate(dto)).resolves.toHaveLength(0);
  });

  it('rejects a non-string Arabic name', async () => {
    const dto = Object.assign(new CreateAgriculturalProductDto(), {
      ...validDto,
      nameAr: 123,
    });

    const errors = await validate(dto);

    expect(errors.some((error) => error.property === 'nameAr')).toBe(true);
  });

  it('rejects names longer than 200 characters', async () => {
    const dto = Object.assign(new CreateAgriculturalProductDto(), {
      ...validDto,
      nameAr: 'ز'.repeat(201),
    });

    const errors = await validate(dto);

    expect(errors.some((error) => error.property === 'nameAr')).toBe(true);
  });
});
