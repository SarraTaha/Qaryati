import { NotFoundException } from '@nestjs/common';
import type { Repository } from 'typeorm';
import type { Governorate } from './entities/governorate.entity';
import { GovernoratesService } from './governorates.service';

describe('GovernoratesService', () => {
  const row = {
    id: '11',
    nameAr: 'الخليل',
    nameEn: 'Hebron',
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z'),
  };

  const buildService = (
    repo: Partial<Record<keyof Repository<Governorate>, jest.Mock>>,
  ) => new GovernoratesService(repo as unknown as Repository<Governorate>);

  it('lists governorates ordered by English name', async () => {
    const find = jest.fn().mockResolvedValue([row]);
    const result = await buildService({ find }).findAll();

    expect(find).toHaveBeenCalledWith({ order: { nameEn: 'ASC' } });
    expect(result).toEqual([
      expect.objectContaining({ id: '11', nameAr: 'الخليل', nameEn: 'Hebron' }),
    ]);
  });

  it('returns one governorate', async () => {
    const findOneBy = jest.fn().mockResolvedValue(row);
    const result = await buildService({ findOneBy }).findOne('11');

    expect(findOneBy).toHaveBeenCalledWith({ id: '11' });
    expect(result.id).toBe('11');
  });

  it('throws NotFoundException for an unknown governorate', async () => {
    const findOneBy = jest.fn().mockResolvedValue(null);
    await expect(buildService({ findOneBy }).findOne('999')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('reports whether a governorate exists', async () => {
    const existsBy = jest
      .fn()
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false);
    const service = buildService({ existsBy });

    await expect(service.existsById('11')).resolves.toBe(true);
    await expect(service.existsById('999')).resolves.toBe(false);
  });
});
