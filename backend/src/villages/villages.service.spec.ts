import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { DataSource, QueryFailedError, type Repository } from 'typeorm';
import type { GovernoratesService } from '../governorates/governorates.service';
import type { CreateVillageAlternativeNameDto } from './dto/create-village-alternative-name.dto';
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

const alternativeNameDto: CreateVillageAlternativeNameDto = {
  name: 'بيت أُمّر',
  nameType: 'ALTERNATIVE' as CreateVillageAlternativeNameDto['nameType'],
  languageCode: 'ar',
  sourceReference: 'Local oral history',
};

const storedAlternativeName = (
  overrides: Partial<VillageAlternativeName> = {},
): VillageAlternativeName => ({
  id: '10',
  villageId: '1',
  name: 'بيت أُمّر',
  nameType: alternativeNameDto.nameType,
  languageCode: 'ar',
  sourceReference: 'Local oral history',
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-01T00:00:00Z'),
  ...overrides,
});

const databaseError = (code: string): QueryFailedError =>
  new QueryFailedError('QUERY', [], {
    code,
  } as unknown as Error);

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
  let dataSource: { transaction: jest.Mock; query: jest.Mock };
  let domainAudit: { record: jest.Mock };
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
      create: jest.fn((value: Partial<VillageAlternativeName>) => value),
      save: jest.fn((value: Partial<VillageAlternativeName>) =>
        Promise.resolve(storedAlternativeName(value)),
      ),
      find: jest.fn().mockResolvedValue([]),
    };

    governorates = {
      existsById: jest.fn().mockResolvedValue(true),
    };

    dataSource = {
      query: jest.fn().mockResolvedValue([{ total_count: '0', id: null }]),
      transaction: jest.fn(
        async (callback: (manager: unknown) => Promise<unknown>) =>
          callback({
            create: (_entity: unknown, value: unknown): unknown =>
              repo.create(value) as unknown,
            save: (_entity: unknown, value: unknown): unknown =>
              repo.save(value) as unknown,
            findOne: (_entity: unknown, options: { where: { id: string } }) =>
              repo.findOneBy(options.where) as unknown,
          }),
      ),
    };
    domainAudit = { record: jest.fn().mockResolvedValue({ id: '1' }) };

    service = new VillagesService(
      repo as unknown as Repository<Village>,
      governorates as unknown as GovernoratesService,
      alternativeNames as unknown as Repository<VillageAlternativeName>,
      dataSource as unknown as DataSource,
      domainAudit,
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

      const result = await service.create(dto, '42');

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

    it('records village creation with the JWT actor in the same transaction', async () => {
      repo.findOneBy.mockResolvedValue(storedVillage());

      await service.create(dto, '42');

      expect(dataSource.transaction).toHaveBeenCalledTimes(1);
      expect(domainAudit.record).toHaveBeenCalledWith(
        expect.objectContaining({
          create: expect.any(Function) as unknown,
          save: expect.any(Function) as unknown,
        }),
        expect.objectContaining({
          actorUserId: '42',
          entityType: 'VILLAGE',
          entityId: '1',
          action: 'CREATE',
          changes: expect.objectContaining({
            nameAr: dto.nameAr,
            governorateId: '11',
          }) as unknown,
        }),
      );
    });
    it('rejects village creation when audit recording fails', async () => {
      domainAudit.record.mockRejectedValue(new Error('Audit write failed'));

      await expect(service.create(dto, '42')).rejects.toThrow(
        'Audit write failed',
      );

      expect(dataSource.transaction).toHaveBeenCalledTimes(1);
      expect(repo.save).toHaveBeenCalledTimes(1);
      expect(domainAudit.record).toHaveBeenCalledTimes(1);
      expect(repo.findOneBy).not.toHaveBeenCalled();
    });
    it('stores missing optional fields as null', async () => {
      repo.findOneBy.mockResolvedValue(
        storedVillage({
          nameEn: null,
          latitude: null,
          longitude: null,
        }),
      );

      await service.create(
        {
          nameAr: 'بيت أمر',
          governorateId: '11',
        },
        '42',
      );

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
        service.create({ ...dto, governorateId: '999' }, '42'),
      ).rejects.toThrow(UnprocessableEntityException);

      expect(repo.save).not.toHaveBeenCalled();
    });

    it('maps a database foreign-key violation to the same error', async () => {
      repo.save.mockRejectedValue(databaseError('23503'));

      await expect(service.create(dto, '42')).rejects.toThrow(
        UnprocessableEntityException,
      );
    });

    it('rethrows unrelated database errors', async () => {
      repo.save.mockRejectedValue(databaseError('08006'));

      await expect(service.create(dto, '42')).rejects.toThrow(QueryFailedError);
    });

    it('rejects a lone coordinate before touching the database', async () => {
      await expect(
        service.create({ ...dto, longitude: undefined }, '42'),
      ).rejects.toThrow(BadRequestException);

      expect(governorates.existsById).not.toHaveBeenCalled();
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('rejects out-of-range coordinates', async () => {
      await expect(
        service.create({ ...dto, latitude: '91' }, '42'),
      ).rejects.toThrow(BadRequestException);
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

    it('preserves the total when an optimized search page is empty', async () => {
      dataSource.query.mockResolvedValue([{ total_count: '1', id: null }]);

      const result = await service.findAll({
        search: '4321',
        page: 11,
        limit: 10,
        sortBy: VillageSortBy.NameAr,
        sortOrder: VillageSortOrder.Asc,
      });

      expect(result).toEqual({
        items: [],
        page: 11,
        limit: 10,
        total: 1,
        totalPages: 1,
      });
      expect(dataSource.query).toHaveBeenCalledWith(expect.any(String), [
        '%4321%',
        10,
        100,
      ]);
    });

    it('returns an optimized search village with canonical response fields', async () => {
      dataSource.query.mockResolvedValue([
        {
          total_count: '1',
          id: '1',
          name_ar: 'بيت أمر',
          name_en: 'Beit Ummar',
          name_origin: null,
          governorate_id: '11',
          latitude: '31.620400',
          longitude: '35.117100',
          location_description: null,
          created_at: new Date('2026-01-01T00:00:00Z'),
          updated_at: new Date('2026-01-01T00:00:00Z'),
        },
      ]);

      const result = await service.findAll({
        search: '4321',
        page: 1,
        limit: 10,
        sortBy: VillageSortBy.NameAr,
        sortOrder: VillageSortOrder.Asc,
      });
      expect(result.total).toBe(1);
      expect(result.items).toHaveLength(1);
      expect(result.items[0]).toEqual(
        expect.objectContaining({
          id: '1',
          nameAr: 'بيت أمر',
          governorateId: '11',
        }),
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

      expect(dataSource.query).toHaveBeenCalledWith(
        expect.stringContaining('WITH matched AS MATERIALIZED'),
        ['%Beit%', 10, 0],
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

  describe('update', () => {
    it('updates only provided fields and returns the saved village', async () => {
      const village = storedVillage();
      repo.findOneBy.mockResolvedValue(village);

      const result = await service.update(
        '1',
        {
          nameAr: 'بيت أُمّر',
          nameOrigin: 'اسم تاريخي',
        },
        '42',
      );

      expect(repo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          id: '1',
          nameAr: 'بيت أُمّر',
          nameOrigin: 'اسم تاريخي',
          nameEn: 'Beit Ummar',
          governorateId: '11',
        }),
      );
      expect(governorates.existsById).not.toHaveBeenCalled();
      expect(result).toMatchObject({
        id: '1',
        nameAr: 'بيت أُمّر',
        nameOrigin: 'اسم تاريخي',
      });
    });

    it('records village updates with before and after values', async () => {
      repo.findOneBy.mockResolvedValue(storedVillage());

      await service.update('1', { nameEn: 'Updated Village' }, '42');

      expect(dataSource.transaction).toHaveBeenCalledTimes(1);
      expect(domainAudit.record).toHaveBeenCalledWith(
        expect.objectContaining({
          findOne: expect.any(Function) as unknown,
          save: expect.any(Function) as unknown,
        }),
        expect.objectContaining({
          actorUserId: '42',
          entityType: 'VILLAGE',
          entityId: '1',
          action: 'UPDATE',
          changes: {
            before: expect.objectContaining({
              nameEn: 'Beit Ummar',
            }) as unknown,
            after: expect.objectContaining({
              nameEn: 'Updated Village',
            }) as unknown,
          },
        }),
      );
    });
    it('rejects village updates when audit recording fails', async () => {
      repo.findOneBy.mockResolvedValue(storedVillage());
      domainAudit.record.mockRejectedValue(new Error('Audit write failed'));

      await expect(
        service.update('1', { nameEn: 'Updated Village' }, '42'),
      ).rejects.toThrow('Audit write failed');

      expect(dataSource.transaction).toHaveBeenCalledTimes(1);
      expect(repo.save).toHaveBeenCalledTimes(1);
      expect(domainAudit.record).toHaveBeenCalledTimes(1);
    });
    it('updates a governorate after confirming it exists', async () => {
      repo.findOneBy.mockResolvedValue(storedVillage());

      await service.update('1', { governorateId: '12' }, '42');

      expect(governorates.existsById).toHaveBeenCalledWith('12');
      expect(repo.save).toHaveBeenCalledWith(
        expect.objectContaining({ governorateId: '12' }),
      );
    });

    it('updates both coordinates together', async () => {
      repo.findOneBy.mockResolvedValue(storedVillage());

      await service.update(
        '1',
        {
          latitude: '31.5',
          longitude: '35.2',
        },
        '42',
      );

      expect(repo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          latitude: '31.5',
          longitude: '35.2',
        }),
      );
    });

    it('rejects an unknown village without saving', async () => {
      repo.findOneBy.mockResolvedValue(null);

      await expect(
        service.update('999', { nameAr: 'اسم جديد' }, '42'),
      ).rejects.toThrow(NotFoundException);

      expect(repo.save).not.toHaveBeenCalled();
    });

    it('rejects an unknown governorate without saving', async () => {
      repo.findOneBy.mockResolvedValue(storedVillage());
      governorates.existsById.mockResolvedValue(false);

      await expect(
        service.update('1', { governorateId: '999' }, '42'),
      ).rejects.toThrow(UnprocessableEntityException);

      expect(repo.save).not.toHaveBeenCalled();
    });

    it('rejects updating latitude without longitude', async () => {
      repo.findOneBy.mockResolvedValue(storedVillage());

      await expect(
        service.update('1', { latitude: '31.5' }, '42'),
      ).rejects.toThrow(BadRequestException);

      expect(repo.save).not.toHaveBeenCalled();
    });

    it('rejects updating longitude without latitude', async () => {
      repo.findOneBy.mockResolvedValue(storedVillage());

      await expect(
        service.update('1', { longitude: '35.2' }, '42'),
      ).rejects.toThrow(BadRequestException);

      expect(repo.save).not.toHaveBeenCalled();
    });

    it('rejects out-of-range coordinates without saving', async () => {
      repo.findOneBy.mockResolvedValue(storedVillage());

      await expect(
        service.update(
          '1',
          {
            latitude: '91',
            longitude: '35',
          },
          '42',
        ),
      ).rejects.toThrow(BadRequestException);

      expect(repo.save).not.toHaveBeenCalled();
    });

    it('maps governorate foreign-key violations to 422', async () => {
      repo.findOneBy.mockResolvedValue(storedVillage());
      repo.save.mockRejectedValue(databaseError('23503'));

      await expect(
        service.update('1', { governorateId: '12' }, '42'),
      ).rejects.toThrow(UnprocessableEntityException);
    });

    it('rethrows unrelated database errors', async () => {
      repo.findOneBy.mockResolvedValue(storedVillage());
      repo.save.mockRejectedValue(databaseError('08006'));

      await expect(
        service.update('1', { nameAr: 'اسم جديد' }, '42'),
      ).rejects.toThrow(QueryFailedError);
    });
  });

  describe('addAlternativeName', () => {
    beforeEach(() => {
      repo.existsBy.mockResolvedValue(true);
    });

    it('creates and returns an alternative name', async () => {
      const result = await service.addAlternativeName('1', alternativeNameDto);

      expect(repo.existsBy).toHaveBeenCalledWith({ id: '1' });
      expect(alternativeNames.create).toHaveBeenCalledWith({
        villageId: '1',
        name: 'بيت أُمّر',
        nameType: alternativeNameDto.nameType,
        languageCode: 'ar',
        sourceReference: 'Local oral history',
      });
      expect(alternativeNames.save).toHaveBeenCalledTimes(1);
      expect(result).toMatchObject({
        id: '10',
        villageId: '1',
        name: 'بيت أُمّر',
      });
    });

    it('trims whitespace from the submitted name', async () => {
      await service.addAlternativeName('1', {
        ...alternativeNameDto,
        name: '  بيت أُمّر  ',
      });

      expect(alternativeNames.create).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'بيت أُمّر' }),
      );
    });

    it('sets optional fields to null when omitted', async () => {
      await service.addAlternativeName('1', {
        name: 'Historic Name',
        nameType: alternativeNameDto.nameType,
      });

      expect(alternativeNames.create).toHaveBeenCalledWith({
        villageId: '1',
        name: 'Historic Name',
        nameType: alternativeNameDto.nameType,
        languageCode: null,
        sourceReference: null,
      });
    });

    it('rejects an unknown village without creating a name', async () => {
      repo.existsBy.mockResolvedValue(false);

      await expect(
        service.addAlternativeName('999', alternativeNameDto),
      ).rejects.toThrow(NotFoundException);

      expect(alternativeNames.create).not.toHaveBeenCalled();
      expect(alternativeNames.save).not.toHaveBeenCalled();
    });

    it('returns ConflictException for a duplicate name', async () => {
      alternativeNames.save.mockRejectedValue(databaseError('23505'));

      await expect(
        service.addAlternativeName('1', alternativeNameDto),
      ).rejects.toThrow(ConflictException);
    });

    it('returns NotFoundException if the village is deleted during saving', async () => {
      alternativeNames.save.mockRejectedValue(databaseError('23503'));

      await expect(
        service.addAlternativeName('1', alternativeNameDto),
      ).rejects.toThrow(NotFoundException);
    });

    it('rethrows unrelated database errors', async () => {
      alternativeNames.save.mockRejectedValue(databaseError('08006'));

      await expect(
        service.addAlternativeName('1', alternativeNameDto),
      ).rejects.toThrow(QueryFailedError);
    });
  });

  describe('findAlternativeNames', () => {
    beforeEach(() => {
      repo.existsBy.mockResolvedValue(true);
    });

    it('returns the village names in deterministic order', async () => {
      alternativeNames.find.mockResolvedValue([
        storedAlternativeName(),
        storedAlternativeName({
          id: '11',
          name: 'Beit Ummar',
          languageCode: 'en',
        }),
      ]);

      const result = await service.findAlternativeNames('1');

      expect(repo.existsBy).toHaveBeenCalledWith({ id: '1' });
      expect(alternativeNames.find).toHaveBeenCalledWith({
        where: { villageId: '1' },
        order: {
          nameType: 'ASC',
          name: 'ASC',
          id: 'ASC',
        },
      });
      expect(result).toHaveLength(2);
      expect(result.map((item) => item.name)).toEqual([
        'بيت أُمّر',
        'Beit Ummar',
      ]);
    });

    it('returns an empty array when the village has no alternative names', async () => {
      await expect(service.findAlternativeNames('1')).resolves.toEqual([]);

      expect(alternativeNames.find).toHaveBeenCalledTimes(1);
    });

    it('rejects an unknown village without querying the names table', async () => {
      repo.existsBy.mockResolvedValue(false);

      await expect(service.findAlternativeNames('999')).rejects.toThrow(
        NotFoundException,
      );

      expect(alternativeNames.find).not.toHaveBeenCalled();
    });

    it('propagates repository errors', async () => {
      alternativeNames.find.mockRejectedValue(databaseError('08006'));

      await expect(service.findAlternativeNames('1')).rejects.toThrow(
        QueryFailedError,
      );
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
