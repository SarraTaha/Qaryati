import { NotFoundException } from '@nestjs/common';
/* eslint-disable @typescript-eslint/no-unsafe-return, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unnecessary-type-assertion */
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
      create: jest.fn(
        (value: AgriculturalProduct): AgriculturalProduct => value,
      ),
      save: jest.fn((value) => Promise.resolve({ ...value, id: '1' })),
      find: jest.fn(),
    };

    villagesService = {
      existsById: jest.fn().mockResolvedValue(true),
    };

    service = new AgricultureService(
      repo as unknown as Repository<AgriculturalProduct>,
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
    const dto: CreateAgriculturalProductDto = {
      nameAr: 'Ø²ÙŠØªÙˆÙ†',
      nameEn: 'Olives',
      description: 'Ø¥Ù†ØªØ§Ø¬ Ø§Ù„Ø²ÙŠØªÙˆÙ† Ø§Ù„Ù…Ø­Ù„ÙŠ',
    };

    it('creates an agricultural product for an existing village', async () => {
      const result = await service.create('1', dto, 'test-actor-id');

      expect(villagesService.existsById).toHaveBeenCalledWith('1');

      expect(repo.create).toHaveBeenCalledWith({
        villageId: '1',
        nameAr: 'Ø²ÙŠØªÙˆÙ†',
        nameEn: 'Olives',
        description: 'Ø¥Ù†ØªØ§Ø¬ Ø§Ù„Ø²ÙŠØªÙˆÙ† Ø§Ù„Ù…Ø­Ù„ÙŠ',
        sourceReference: null,
      });

      expect(repo.save).toHaveBeenCalled();

      expect(result).toMatchObject({
        id: '1',
        villageId: '1',
        nameAr: 'Ø²ÙŠØªÙˆÙ†',
        nameEn: 'Olives',
      });
    });

    it('stores missing optional fields as null', async () => {
      await service.create('1', { nameAr: 'Ø²ÙŠØªÙˆÙ†' }, 'test-actor-id');

      expect(repo.create).toHaveBeenCalledWith({
        villageId: '1',
        nameAr: 'Ø²ÙŠØªÙˆÙ†',
        nameEn: null,
        description: null,
        sourceReference: null,
      });
    });

    it('stores source reference when provided', async () => {
      const dtoWithSource: CreateAgriculturalProductDto = {
        nameAr: 'Ø²ÙŠØªÙˆÙ†',
        sourceReference: 'ÙˆØ²Ø§Ø±Ø© Ø§Ù„Ø²Ø±Ø§Ø¹Ø© Ø§Ù„ÙÙ„Ø³Ø·ÙŠÙ†ÙŠØ©',
      };

      const result = await service.create('1', dtoWithSource, 'test-actor-id');

      expect(repo.create).toHaveBeenCalledWith({
        villageId: '1',
        nameAr: 'Ø²ÙŠØªÙˆÙ†',
        nameEn: null,
        description: null,
        sourceReference: 'ÙˆØ²Ø§Ø±Ø© Ø§Ù„Ø²Ø±Ø§Ø¹Ø© Ø§Ù„ÙÙ„Ø³Ø·ÙŠÙ†ÙŠØ©',
      });

      expect(result).toMatchObject({
        id: '1',
        sourceReference: 'ÙˆØ²Ø§Ø±Ø© Ø§Ù„Ø²Ø±Ø§Ø¹Ø© Ø§Ù„ÙÙ„Ø³Ø·ÙŠÙ†ÙŠØ©',
      });
    });

    it('rejects creation when the village does not exist', async () => {
      villagesService.existsById.mockResolvedValue(false);

      await expect(
        service.create('999999999', dto, 'test-actor-id'),
      ).rejects.toThrow(NotFoundException);

      expect(repo.create).not.toHaveBeenCalled();
      expect(repo.save).not.toHaveBeenCalled();
    });
  });

  describe('findByVillage', () => {
    it('returns products ordered by id ascending', async () => {
      const products = [
        { id: '1', villageId: '1', nameAr: 'Ø²ÙŠØªÙˆÙ†' },
        { id: '2', villageId: '1', nameAr: 'Ø¹Ù†Ø¨' },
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
