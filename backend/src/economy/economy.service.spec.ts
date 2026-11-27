import { NotFoundException } from '@nestjs/common';
/* eslint-disable @typescript-eslint/no-unsafe-return, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unnecessary-type-assertion */
import { type Repository } from 'typeorm';
import { VillagesService } from '../villages/villages.service';
import { CreateEconomicActivityDto } from './dto/create-economic-activity.dto';
import {
  EconomicActivity,
  EconomicActivityType,
} from './entities/economic-activity.entity';
import { EconomyService } from './economy.service';

describe('EconomyService', () => {
  let service: EconomyService;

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
      create: jest.fn((value: EconomicActivity): EconomicActivity => value),
      save: jest.fn((value) => Promise.resolve({ ...value, id: '1' })),
      find: jest.fn(),
    };

    villagesService = {
      existsById: jest.fn().mockResolvedValue(true),
    };

    service = new EconomyService(
      repo as unknown as Repository<EconomicActivity>,
      villagesService as unknown as VillagesService,
      {
        transaction: jest.fn((callback) =>
          callback({
            create: (_entity: unknown, value: unknown) => repo.create(value),
            save: (_entity: unknown, value: unknown) => repo.save(value),
          }),
        ),
      } as never,
      { record: jest.fn().mockResolvedValue({ id: '99' }) } as never,
    );
  });

  describe('create', () => {
    const dto: CreateEconomicActivityDto = {
      nameAr: 'صناعة الصابون',
      nameEn: 'Soap making',
      activityType: EconomicActivityType.LOCAL_INDUSTRY,
      description: 'صناعة محلية تقليدية',
    };

    it('creates an activity for an existing village', async () => {
      const result = await service.create('1', dto, 'test-actor-id');

      expect(villagesService.existsById).toHaveBeenCalledWith('1');

      expect(repo.create).toHaveBeenCalledWith({
        villageId: '1',
        nameAr: 'صناعة الصابون',
        nameEn: 'Soap making',
        activityType: EconomicActivityType.LOCAL_INDUSTRY,
        description: 'صناعة محلية تقليدية',
        sourceReference: null,
      });

      expect(repo.save).toHaveBeenCalled();

      expect(result).toMatchObject({
        id: '1',
        villageId: '1',
        nameAr: 'صناعة الصابون',
      });
    });

    it('stores missing optional fields as null', async () => {
      await service.create(
        '1',
        {
          nameAr: 'التجارة',
          activityType: EconomicActivityType.TRADE,
        },
        'test-actor-id',
      );

      expect(repo.create).toHaveBeenCalledWith({
        villageId: '1',
        nameAr: 'التجارة',
        nameEn: null,
        activityType: EconomicActivityType.TRADE,
        description: null,
        sourceReference: null,
      });
    });

    it('stores source reference when provided', async () => {
      await service.create(
        '1',
        {
          nameAr: 'الحرف اليدوية',
          activityType: EconomicActivityType.TRADITIONAL_CRAFT,
          sourceReference: 'سجلات البلدية',
        },
        'test-actor-id',
      );

      expect(repo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          sourceReference: 'سجلات البلدية',
        }),
      );
    });

    it('rejects creation when village does not exist', async () => {
      villagesService.existsById.mockResolvedValue(false);

      await expect(service.create('999', dto, 'test-actor-id')).rejects.toThrow(
        NotFoundException,
      );

      expect(repo.create).not.toHaveBeenCalled();
      expect(repo.save).not.toHaveBeenCalled();
    });
  });

  describe('findByVillage', () => {
    it('returns activities ordered by id ascending', async () => {
      const activities = [
        { id: '1', villageId: '1', nameAr: 'التجارة' },
        { id: '2', villageId: '1', nameAr: 'السياحة' },
      ];

      repo.find.mockResolvedValue(activities);

      const result = await service.findByVillage('1');

      expect(repo.find).toHaveBeenCalledWith({
        where: { villageId: '1' },
        order: { id: 'ASC' },
      });

      expect(result).toEqual(activities);
    });

    it('rejects retrieval when village does not exist', async () => {
      villagesService.existsById.mockResolvedValue(false);

      await expect(service.findByVillage('999')).rejects.toThrow(
        NotFoundException,
      );

      expect(repo.find).not.toHaveBeenCalled();
    });
  });
});
