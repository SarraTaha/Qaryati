import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { QueryFailedError, type Repository } from 'typeorm';
import type { VillagesService } from '../villages/villages.service';
import { CreateVillageRelationshipDto } from './dto/create-village-relationship.dto';
import {
  VillageRelationship,
  VillageRelationshipType,
} from './entities/village-relationship.entity';
import { VillageRelationshipsService } from './village-relationships.service';

const storedRelationship = (
  overrides: Partial<VillageRelationship> = {},
): VillageRelationship => ({
  id: '10',
  villageId: '1',
  relatedVillageId: null,
  relatedPlaceName: 'Hebron',
  relationshipType: VillageRelationshipType.NEARBY,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  ...overrides,
});

const databaseError = (code: string): QueryFailedError =>
  new QueryFailedError('QUERY', [], {
    code,
  } as unknown as Error);

describe('VillageRelationshipsService', () => {
  let repository: {
    create: jest.Mock;
    save: jest.Mock;
    manager: {
      query: jest.Mock;
    };
  };

  let villagesService: {
    existsById: jest.Mock;
  };

  let service: VillageRelationshipsService;

  const validDto: CreateVillageRelationshipDto = {
    relationshipType: VillageRelationshipType.NEARBY,
    relatedPlaceName: 'Hebron',
  };

  beforeEach(() => {
    repository = {
      create: jest.fn((value: Partial<VillageRelationship>) => value),
      save: jest.fn((value: Partial<VillageRelationship>) =>
        Promise.resolve(storedRelationship(value)),
      ),
      manager: {
        query: jest.fn().mockResolvedValue([]),
      },
    };

    villagesService = {
      existsById: jest.fn().mockResolvedValue(true),
    };

    service = new VillageRelationshipsService(
      repository as unknown as Repository<VillageRelationship>,
      villagesService as unknown as VillagesService,
    );
  });

  describe('create', () => {
    it('creates a relationship with a named locality', async () => {
      const result = await service.create('1', validDto);

      expect(villagesService.existsById).toHaveBeenCalledWith('1');

      expect(repository.create).toHaveBeenCalledWith({
        villageId: '1',
        relatedVillageId: null,
        relatedPlaceName: 'Hebron',
        relationshipType: VillageRelationshipType.NEARBY,
      });

      expect(repository.save).toHaveBeenCalledTimes(1);

      expect(result).toMatchObject({
        id: '10',
        villageId: '1',
        relatedPlaceName: 'Hebron',
      });
    });

    it('trims whitespace from a locality name', async () => {
      await service.create('1', {
        relationshipType: VillageRelationshipType.NEARBY,
        relatedPlaceName: '  Hebron  ',
      });

      expect(repository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          relatedPlaceName: 'Hebron',
        }),
      );
    });

    it('creates a relationship with another existing village', async () => {
      await service.create('1', {
        relationshipType: VillageRelationshipType.NEARBY,
        relatedVillageId: '2',
      });

      expect(villagesService.existsById).toHaveBeenCalledWith('2');

      expect(repository.create).toHaveBeenCalledWith({
        villageId: '1',
        relatedVillageId: '2',
        relatedPlaceName: null,
        relationshipType: VillageRelationshipType.NEARBY,
      });
    });

    it('rejects a missing source village', async () => {
      villagesService.existsById.mockResolvedValue(false);

      await expect(service.create('999', validDto)).rejects.toThrow(
        NotFoundException,
      );

      expect(repository.save).not.toHaveBeenCalled();
    });

    it('rejects a missing related village', async () => {
      villagesService.existsById
        .mockResolvedValueOnce(true)
        .mockResolvedValueOnce(false);

      await expect(
        service.create('1', {
          relationshipType: VillageRelationshipType.NEARBY,
          relatedVillageId: '999',
        }),
      ).rejects.toThrow(NotFoundException);

      expect(repository.save).not.toHaveBeenCalled();
    });

    it('rejects a relationship with itself', async () => {
      await expect(
        service.create('1', {
          relationshipType: VillageRelationshipType.NEARBY,
          relatedVillageId: '1',
        }),
      ).rejects.toThrow(BadRequestException);

      expect(repository.save).not.toHaveBeenCalled();
    });

    it('rejects both relationship targets', async () => {
      await expect(
        service.create('1', {
          relationshipType: VillageRelationshipType.NEARBY,
          relatedVillageId: '2',
          relatedPlaceName: 'Hebron',
        }),
      ).rejects.toThrow(
        'Provide exactly one of relatedVillageId or relatedPlaceName',
      );

      expect(repository.save).not.toHaveBeenCalled();
    });

    it('rejects missing relationship targets', async () => {
      await expect(
        service.create('1', {
          relationshipType: VillageRelationshipType.NEARBY,
        }),
      ).rejects.toThrow(BadRequestException);

      expect(repository.save).not.toHaveBeenCalled();
    });

    it('rejects a BIGINT greater than PostgreSQL maximum', async () => {
      await expect(
        service.create('1', {
          relationshipType: VillageRelationshipType.NEARBY,
          relatedVillageId: '9223372036854775808',
        }),
      ).rejects.toThrow(BadRequestException);

      expect(repository.save).not.toHaveBeenCalled();
    });

    it('rejects an invalid relationship type', async () => {
      await expect(
        service.create('1', {
          relationshipType: 'INVALID' as VillageRelationshipType,
          relatedPlaceName: 'Hebron',
        }),
      ).rejects.toThrow(BadRequestException);

      expect(repository.save).not.toHaveBeenCalled();
    });

    it('rejects an empty locality name', async () => {
      await expect(
        service.create('1', {
          relationshipType: VillageRelationshipType.NEARBY,
          relatedPlaceName: '   ',
        }),
      ).rejects.toThrow(BadRequestException);

      expect(repository.save).not.toHaveBeenCalled();
    });

    it('rejects a locality name longer than 200 characters', async () => {
      await expect(
        service.create('1', {
          relationshipType: VillageRelationshipType.NEARBY,
          relatedPlaceName: 'A'.repeat(201),
        }),
      ).rejects.toThrow(BadRequestException);

      expect(repository.save).not.toHaveBeenCalled();
    });

    it('maps duplicate database errors to ConflictException', async () => {
      repository.save.mockRejectedValue(databaseError('23505'));

      await expect(service.create('1', validDto)).rejects.toThrow(
        ConflictException,
      );
    });

    it('maps foreign-key errors to NotFoundException', async () => {
      repository.save.mockRejectedValue(databaseError('23503'));

      await expect(service.create('1', validDto)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('maps database check violations to BadRequestException', async () => {
      repository.save.mockRejectedValue(databaseError('23514'));

      await expect(service.create('1', validDto)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('propagates unrelated database errors', async () => {
      repository.save.mockRejectedValue(databaseError('08006'));

      await expect(service.create('1', validDto)).rejects.toThrow(
        QueryFailedError,
      );
    });
  });

  describe('findAll', () => {
    it('retrieves relationships using parameterized raw SQL', async () => {
      repository.manager.query.mockResolvedValue([
        {
          id: '10',
          village_id: '1',
          related_village_id: null,
          related_place_name: 'Hebron',
          relationship_type: VillageRelationshipType.NEARBY,
          created_at: new Date('2026-01-01T00:00:00Z'),
        },
      ]);

      const result = await service.findAll('1');

      expect(repository.manager.query).toHaveBeenCalledWith(
        expect.stringContaining('WHERE village_id = $1'),
        ['1'],
      );

      expect(result).toHaveLength(1);
      expect(result[0]).toMatchObject({
        id: '10',
        villageId: '1',
        relatedPlaceName: 'Hebron',
      });
    });

    it('returns an empty list when no relationships exist', async () => {
      await expect(service.findAll('1')).resolves.toEqual([]);

      expect(repository.manager.query).toHaveBeenCalledTimes(1);
    });

    it('rejects an unknown village without executing SQL', async () => {
      villagesService.existsById.mockResolvedValue(false);

      await expect(service.findAll('999')).rejects.toThrow(NotFoundException);

      expect(repository.manager.query).not.toHaveBeenCalled();
    });

    it('propagates raw SQL database failures', async () => {
      repository.manager.query.mockRejectedValue(databaseError('08006'));

      await expect(service.findAll('1')).rejects.toThrow(QueryFailedError);
    });
  });
});
