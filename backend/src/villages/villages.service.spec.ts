import {
  BadRequestException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { QueryFailedError, type Repository } from 'typeorm';
import type { GovernoratesService } from '../governorates/governorates.service';
import type { CreateVillageDto } from './dto/create-village.dto';
import type { Village } from './entities/village.entity';
import { VillagesService } from './villages.service';

const storedVillage = (overrides: Partial<Village> = {}): Village => ({
  id: '1',
  nameAr: 'بيت أمر',
  nameEn: 'Beit Ummar',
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
  };
  let governorates: { existsById: jest.Mock };
  let service: VillagesService;

  beforeEach(() => {
    repo = {
      create: jest.fn((value: Partial<Village>) => value),
      save: jest.fn((value: Partial<Village>) =>
        Promise.resolve({ ...value, id: '1' }),
      ),
      find: jest.fn(),
      findOneBy: jest.fn(),
      existsBy: jest.fn(),
    };
    governorates = { existsById: jest.fn().mockResolvedValue(true) };
    service = new VillagesService(
      repo as unknown as Repository<Village>,
      governorates as unknown as GovernoratesService,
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

    it('creates a village and returns the stored (canonical) row', async () => {
      repo.findOneBy.mockResolvedValue(storedVillage());

      const result = await service.create(dto);

      expect(governorates.existsById).toHaveBeenCalledWith('11');
      expect(repo.create).toHaveBeenCalledWith({
        nameAr: 'بيت أمر',
        nameEn: 'Beit Ummar',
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
        storedVillage({ nameEn: null, latitude: null, longitude: null }),
      );

      await service.create({ nameAr: 'بيت أمر', governorateId: '11' });

      expect(repo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          nameEn: null,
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
    it('returns villages ordered by id', async () => {
      repo.find.mockResolvedValue([
        storedVillage(),
        storedVillage({ id: '2' }),
      ]);

      const result = await service.findAll();

      expect(repo.find).toHaveBeenCalledWith({ order: { id: 'ASC' } });
      expect(result.map((v) => v.id)).toEqual(['1', '2']);
    });
  });

  describe('findOne', () => {
    it('returns a village', async () => {
      repo.findOneBy.mockResolvedValue(storedVillage());
      await expect(service.findOne('1')).resolves.toMatchObject({ id: '1' });
    });

    it('throws NotFoundException for an unknown id', async () => {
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
