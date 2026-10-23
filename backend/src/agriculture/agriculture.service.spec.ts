
import { NotFoundException } from '@nestjs/common';
import { type Repository } from 'typeorm';
import { VillagesService } from '../villages/villages.service';
import { CreateAgriculturalProductDto } from './dto/create-agricultural-product.dto';
import { AgriculturalProduct } from './entities/agricultural-product.entity';
import { AgricultureService } from './agriculture.service';

describe('AgricultureService', () => {
  let service: AgricultureService;

  let repo: {
    create: jest.Mock;
    save: jest.Mock;
    find: jest.Mock;
  };

  let villagesService: {
    existsById: jest.Mock;
  };

  beforeEach(() => {
    repo = {
      create: jest.fn((value) => value),
      save: jest.fn((value) =>
        Promise.resolve({ ...value, id: '1' }),
      ),
      find: jest.fn(),
    };

    villagesService = {
      existsById: jest.fn().mockResolvedValue(true),
    };

    service = new AgricultureService(
      repo as unknown as Repository<AgriculturalProduct>,
      villagesService as unknown as VillagesService,
    );
  });

  describe('create', () => {
    const dto: CreateAgriculturalProductDto = {
      nameAr: 'زيتون',
      nameEn: 'Olives',
      description: 'إنتاج الزيتون المحلي',
    };

    it('creates an agricultural product for an existing village', async () => {
      const result = await service.create('1', dto);

      expect(villagesService.existsById).toHaveBeenCalledWith('1');

      expect(repo.create).toHaveBeenCalledWith({
        villageId: '1',
        nameAr: 'زيتون',
        nameEn: 'Olives',
        description: 'إنتاج الزيتون المحلي',
        sourceReference: null,
      });

      expect(repo.save).toHaveBeenCalled();

      expect(result).toMatchObject({
        id: '1',
        villageId: '1',
        nameAr: 'زيتون',
        nameEn: 'Olives',
      });
    });

    it('stores missing optional fields as null', async () => {
      await service.create('1', { nameAr: 'زيتون' });

      expect(repo.create).toHaveBeenCalledWith({
        villageId: '1',
        nameAr: 'زيتون',
        nameEn: null,
        description: null,
        sourceReference: null,
      });
    });

    it('stores source reference when provided', async () => {
      const dtoWithSource: CreateAgriculturalProductDto = {
        nameAr: 'زيتون',
        sourceReference: 'وزارة الزراعة الفلسطينية',
      };

      const result = await service.create('1', dtoWithSource);

      expect(repo.create).toHaveBeenCalledWith({
        villageId: '1',
        nameAr: 'زيتون',
        nameEn: null,
        description: null,
        sourceReference: 'وزارة الزراعة الفلسطينية',
      });

      expect(result).toMatchObject({
        id: '1',
        sourceReference: 'وزارة الزراعة الفلسطينية',
      });
    });

    it('rejects creation when the village does not exist', async () => {
      villagesService.existsById.mockResolvedValue(false);

      await expect(service.create('999999999', dto)).rejects.toThrow(
        NotFoundException,
      );

      expect(repo.create).not.toHaveBeenCalled();
      expect(repo.save).not.toHaveBeenCalled();
    });
  });

  describe('findByVillage', () => {
    it('returns products ordered by id ascending', async () => {
      const products = [
        { id: '1', villageId: '1', nameAr: 'زيتون' },
        { id: '2', villageId: '1', nameAr: 'عنب' },
      ];

      repo.find.mockResolvedValue(products);

      const result = await service.findByVillage('1');

      expect(villagesService.existsById).toHaveBeenCalledWith('1');

      expect(repo.find).toHaveBeenCalledWith({
        where: { villageId: '1' },
        order: { id: 'ASC' },
      });

      expect(result).toEqual(products);
    });

    it('rejects retrieval when the village does not exist', async () => {
      villagesService.existsById.mockResolvedValue(false);

      await expect(service.findByVillage('999999999')).rejects.toThrow(
        NotFoundException,
      );

      expect(repo.find).not.toHaveBeenCalled();
    });
  });
});
