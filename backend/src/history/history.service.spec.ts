import { ConflictException, NotFoundException } from '@nestjs/common';
/* eslint-disable @typescript-eslint/no-unsafe-return, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unnecessary-type-assertion */
import { HistoryService } from './history.service';

describe('HistoryService', () => {
  const repository = {
    findOneBy: jest.fn(),
    create: jest.fn((v: unknown) => v),
    save: jest.fn((v: unknown) =>
      Promise.resolve({ id: '1', ...(v as object) }),
    ),
  };

  const villages = {
    existsById: jest.fn(() => Promise.resolve(true)),
  };

  const service = new HistoryService(
    repository as never,
    villages as never,
    {
      transaction: jest.fn((callback) =>
        callback({
          create: (_entity: unknown, value: unknown) =>
            repository.create(value),
          save: (_entity: unknown, value: unknown) => repository.save(value),
        }),
      ),
    } as never,
    { record: jest.fn().mockResolvedValue({ id: '99' }) } as never,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    villages.existsById.mockResolvedValue(true);
  });

  it('rejects missing villages', async () => {
    villages.existsById.mockResolvedValue(false);

    await expect(service.get('999')).rejects.toThrow(NotFoundException);
  });

  it('rejects reads when no overview exists', async () => {
    repository.findOneBy.mockResolvedValue(null);

    await expect(service.get('1')).rejects.toThrow(NotFoundException);
  });

  it('creates a sourced history record', async () => {
    repository.findOneBy.mockResolvedValue(null);

    await expect(
      service.put(
        '1',
        {
          overview: 'Historic account',
          sourceReference: 'Archive',
        },
        'test-actor-id',
      ),
    ).resolves.toEqual(
      expect.objectContaining({
        villageId: '1',
      }),
    );
  });

  it('prevents silent overwriting', async () => {
    repository.findOneBy.mockResolvedValue({ id: '1' });

    await expect(
      service.put(
        '1',
        {
          overview: 'Changed',
          sourceReference: 'New archive',
        },
        'test-actor-id',
      ),
    ).rejects.toThrow(ConflictException);
  });
});
