import { BadRequestException, NotFoundException } from '@nestjs/common';
/* eslint-disable @typescript-eslint/no-unsafe-return, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unnecessary-type-assertion */
import { type Repository } from 'typeorm';
import { VillagesService } from '../villages/villages.service';
import { FacilitiesService } from './facilities.service';
import {
  CommunityFacility,
  FacilityType,
} from './entities/community-facility.entity';
import { CreateCommunityFacilityDto } from './dto/create-community-facility.dto';

describe('FacilitiesService', () => {
  let service: FacilitiesService;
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
      create: jest.fn((value: CommunityFacility) => value),
      save: jest.fn((value) => Promise.resolve({ ...value, id: '1' })),
      find: jest.fn(),
    };

    villagesService = {
      existsById: jest.fn().mockResolvedValue(true),
    };

    service = new FacilitiesService(
      repo as unknown as Repository<CommunityFacility>,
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

  const dto: CreateCommunityFacilityDto = {
    nameAr: 'مدرسة القرية',
    facilityType: FacilityType.SCHOOL,
  };

  describe('create', () => {
    it('creates a facility for an existing village', async () => {
      const result = await service.create('1', dto, 'test-actor-id');

      expect(villagesService.existsById).toHaveBeenCalledWith('1');
      expect(repo.create).toHaveBeenCalledWith({
        villageId: '1',
        nameAr: 'مدرسة القرية',
        nameEn: null,
        facilityType: FacilityType.SCHOOL,
        description: null,
        latitude: null,
        longitude: null,
        sourceReference: null,
      });
      expect(repo.save).toHaveBeenCalled();
      expect(result).toMatchObject({
        id: '1',
        villageId: '1',
        nameAr: 'مدرسة القرية',
      });
    });

    it('preserves coordinate strings when saving', async () => {
      await service.create(
        '1',
        {
          ...dto,
          latitude: '31.500000',
          longitude: '35.250000',
        },
        'test-actor-id',
      );

      expect(repo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          latitude: '31.500000',
          longitude: '35.250000',
        }),
      );
    });

    it('rejects latitude without longitude', async () => {
      await expect(
        service.create('1', { ...dto, latitude: '31.500000' }, 'test-actor-id'),
      ).rejects.toThrow(BadRequestException);

      expect(repo.save).not.toHaveBeenCalled();
    });

    it('rejects longitude without latitude', async () => {
      await expect(
        service.create(
          '1',
          { ...dto, longitude: '35.250000' },
          'test-actor-id',
        ),
      ).rejects.toThrow(BadRequestException);

      expect(repo.save).not.toHaveBeenCalled();
    });

    it('rejects latitude outside the permitted range', async () => {
      await expect(
        service.create(
          '1',
          {
            ...dto,
            latitude: '91.000000',
            longitude: '35.250000',
          },
          'test-actor-id',
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects longitude outside the permitted range', async () => {
      await expect(
        service.create(
          '1',
          {
            ...dto,
            latitude: '31.500000',
            longitude: '181.000000',
          },
          'test-actor-id',
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects creation when the village does not exist', async () => {
      villagesService.existsById.mockResolvedValue(false);

      await expect(service.create('999', dto, 'test-actor-id')).rejects.toThrow(
        NotFoundException,
      );

      expect(repo.create).not.toHaveBeenCalled();
      expect(repo.save).not.toHaveBeenCalled();
    });
  });

  describe('findByVillage', () => {
    it('returns facilities ordered by id ascending', async () => {
      const facilities = [
        { id: '1', villageId: '1', nameAr: 'مدرسة' },
        { id: '2', villageId: '1', nameAr: 'مكتبة' },
      ];

      repo.find.mockResolvedValue(facilities);

      const result = await service.findByVillage('1');

      expect(repo.find).toHaveBeenCalledWith({
        where: { villageId: '1' },
        order: { id: 'ASC' },
      });
      expect(result).toEqual(facilities);
    });

    it('filters facilities by type', async () => {
      await service.findByVillage('1', FacilityType.SCHOOL);

      expect(repo.find).toHaveBeenCalledWith({
        where: {
          villageId: '1',
          facilityType: FacilityType.SCHOOL,
        },
        order: { id: 'ASC' },
      });
    });

    it('rejects retrieval when the village does not exist', async () => {
      villagesService.existsById.mockResolvedValue(false);

      await expect(service.findByVillage('999')).rejects.toThrow(
        NotFoundException,
      );

      expect(repo.find).not.toHaveBeenCalled();
    });
  });
});
