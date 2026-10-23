import {
  BadRequestException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { QueryFailedError, type Repository } from 'typeorm';
import type { GovernoratesService } from '../governorates/governorates.service';
import type { CreateVillageDto } from './dto/create-village.dto';
import { VillageSortBy, VillageSortOrder } from './dto/village-query.dto';
import type { VillageAlternativeName } from './entities/village-alternative-name.entity';
import type { Village } from './entities/village.entity';
import { VillagesService } from './villages.service';

const storedVillage = (overrides: Partial<Village> = {}): Village => ({
  id: '1',
  nameAr: 'بيت أمر',
  nameEn: 'Beit Ummar',
  nameOrigin: null,
  governorateId: '11',
  latitude: '31.620400',
  longitude: '35.117100',
  locationDescription: null,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-01T00:00:00Z'),
  ...overrides,
});

describe('VillagesService', () => {
  let repo: {
    create: jest.Mock;
    save: jest.Mock;
    find: jest.Mock;
    findOneBy: jest.Mock;
    existsBy: jest.Mock;
    createQueryBuilder: jest.Mock;
  };

  let queryBuilder: {
    andWhere: jest.Mock;
    getCount: jest.Mock;
    orderBy: jest.Mock;
    addOrderBy: jest.Mock;
    skip: jest.Mock;
    take: jest.Mock;
    getMany: jest.Mock;
  };

  let alternativeNames: {
    create: jest.Mock;
    save: jest.Mock;
    find: jest.Mock;
  };

  let governorates: { existsById: jest.Mock };
  let service: VillagesService;

  beforeEach(() => {
    queryBuilder = {
      andWhere: jest.fn().mockReturnThis(),
      getCount: jest.fn().mockResolvedValue(0),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([]),
    };

    repo = {
      create: jest.fn((value: Partial<Village>) => value),
      save: jest.fn((value: Partial<Village>) =>
        Promise.resolve({ ...value, id: '1' }),
      ),
      find: jest.fn(),
      findOneBy: jest.fn(),
      existsBy: jest.fn(),
      createQueryBuilder: jest.fn().mockReturnValue(queryBuilder),
    };

    alternativeNames = {
      create: jest.fn(),
      save: jest.fn(),
      find: jest.fn(),
    };

    governorates = {
      existsById: jest.fn().mockResolvedValue(true),
    };

    service = new VillagesService(
      repo as unknown as Repository<Village>,
      governorates as unknown as GovernoratesService,
      alternativeNames as unknown as Repository<VillageAlternativeName>,
    );
  });

  describe('create', () => {
    const dto: CreateVillageDto = {
      nameAr: 'بيت أمر',
      nameEn: 'Beit Ummar',
      governorateId: '11',
      latitude: '31.6204',
      longitude: '35.1171',
    };

    it('creates a village and returns the stored canonical row', async () => {
      repo.findOneBy.mockResolvedValue(storedVillage());

      const result = await service.create(dto);

      expect(governorates.existsById).toHaveBeenCalledWith('11');
      expect(repo.create).toHaveBeenCalledWith({
        nameAr: 'بيت أمر',
        nameEn: 'Beit Ummar',
        nameOrigin: null,
        governorateId: '11',
        latitude: '31.6204',
        longitude: '35.1171',
        locationDescription: null,
      });
      expect(repo.findOneBy).toHaveBeenCalledWith({ id: '1' });
      expect(result).toMatchObject({
        id: '1',
        latitude: '31.620400',
        longitude: '35.117100',
      });
    });

    it('stores missing optional fields as null', async () => {
      repo.findOneBy.mockResolvedValue(
        storedVillage({
          nameEn: null,
          latitude: null,
          longitude: null,
        }),
      );

      await service.create({
        nameAr: 'بيت أمر',
        governorateId: '11',
      });

      expect(repo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          nameEn: null,
          nameOrigin: null,
          latitude: null,
          longitude: null,
          locationDescription: null,
        }),
      );
    });

    it('rejects an unknown governorate without writing', async () => {
      governorates.existsById.mockResolvedValue(false);

      await expect(
        service.create({ ...dto, governorateId: '999' }),
      ).rejects.toThrow(UnprocessableEntityException);

      expect(repo.save).not.toHaveBeenCalled();
    });

    it('maps a database foreign-key violation to the same error', async () => {
      repo.save.mockRejectedValue(
        new QueryFailedError('INSERT', [], {
          code: '23503',
        } as unknown as Error),
      );

      await expect(service.create(dto)).rejects.toThrow(
        UnprocessableEntityException,
      );
    });

    it('rethrows unrelated database errors', async () => {
      repo.save.mockRejectedValue(
        new QueryFailedError('INSERT', [], {
          code: '08006',
        } as unknown as Error),
      );

      await expect(service.create(dto)).rejects.toThrow(QueryFailedError);
    });

    it('rejects a lone coordinate before touching the database', async () => {
      await expect(
        service.create({ ...dto, longitude: undefined }),
      ).rejects.toThrow(BadRequestException);

      expect(governorates.existsById).not.toHaveBeenCalled();
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('rejects out-of-range coordinates', async () => {
      await expect(service.create({ ...dto, latitude: '91' })).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('findAll', () => {
    it('returns paginated villages ordered by Arabic name and ID', async () => {
      queryBuilder.getCount.mockResolvedValue(2);
      queryBuilder.getMany.mockResolvedValue([
        storedVillage(),
        storedVillage({ id: '2' }),
      ]);

      const result = await service.findAll({
        page: 1,
        limit: 10,
        sortBy: VillageSortBy.NameAr,
        sortOrder: VillageSortOrder.Asc,
      });

      expect(repo.createQueryBuilder).toHaveBeenCalledWith('village');
      expect(queryBuilder.getCount).toHaveBeenCalled();
      expect(queryBuilder.orderBy).toHaveBeenCalledWith(
        'village.name_ar',
        'ASC',
      );
      expect(queryBuilder.addOrderBy).toHaveBeenCalledWith('village.id', 'ASC');
      expect(queryBuilder.skip).toHaveBeenCalledWith(0);
      expect(queryBuilder.take).toHaveBeenCalledWith(10);

      expect(result.items.map((v) => v.id)).toEqual(['1', '2']);
      expect(result.page).toBe(1);
      expect(result.limit).toBe(10);
      expect(result.total).toBe(2);
      expect(result.totalPages).toBe(1);
    });

    it('returns an empty page when no villages match', async () => {
      const result = await service.findAll({
        page: 1,
        limit: 10,
        sortBy: VillageSortBy.NameAr,
        sortOrder: VillageSortOrder.Asc,
      });

      expect(result).toEqual({
        items: [],
        page: 1,
        limit: 10,
        total: 0,
        totalPages: 0,
      });
    });

    it('filters villages by governorate ID', async () => {
      await service.findAll({
        governorateId: '11',
        page: 1,
        limit: 10,
        sortBy: VillageSortBy.NameAr,
        sortOrder: VillageSortOrder.Asc,
      });

      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'village.governorate_id = :governorateId',
        { governorateId: '11' },
      );
    });

    it('searches village names using a parameterized query', async () => {
      await service.findAll({
        search: 'Beit',
        page: 1,
        limit: 10,
        sortBy: VillageSortBy.NameAr,
        sortOrder: VillageSortOrder.Asc,
      });

      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        expect.stringContaining('EXISTS'),
        { search: '%Beit%' },
      );
    });
  });

  describe('findOne', () => {
    it('returns a village', async () => {
      repo.findOneBy.mockResolvedValue(storedVillage());

      await expect(service.findOne('1')).resolves.toMatchObject({
        id: '1',
      });
    });

    it('throws NotFoundException for an unknown ID', async () => {
      repo.findOneBy.mockResolvedValue(null);

      await expect(service.findOne('999')).rejects.toThrow(NotFoundException);
    });
  });

  describe('existsById', () => {
    it('delegates to the repository', async () => {
      repo.existsBy.mockResolvedValue(true);

      await expect(service.existsById('1')).resolves.toBe(true);
      expect(repo.existsBy).toHaveBeenCalledWith({ id: '1' });
    });
  });
});
