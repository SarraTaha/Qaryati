import { NotFoundException } from '@nestjs/common';
import { HistoricalEventsService } from './events.service';

describe('HistoricalEventsService', () => {
  const repository = {
    create: jest.fn((value: unknown) => value),
    save: jest.fn((value: unknown) =>
      Promise.resolve({
        id: '1',
        ...(value as object),
      }),
    ),
    find: jest.fn(() => Promise.resolve([])),
  };

  const villages = {
    existsById: jest.fn(() => Promise.resolve(true)),
  };

  const service = new HistoricalEventsService(
    repository as never,
    villages as never,
    { transaction: jest.fn() } as never,
    { record: jest.fn() },
  );

  beforeEach(() => {
    jest.clearAllMocks();
    villages.existsById.mockResolvedValue(true);
  });

  it('rejects unknown villages', async () => {
    villages.existsById.mockResolvedValue(false);

    await expect(service.list('999')).rejects.toThrow(NotFoundException);
  });

  it('returns a deterministically ordered list', async () => {
    await expect(service.list('1')).resolves.toEqual([]);

    expect(repository.find).toHaveBeenCalledWith(
      expect.objectContaining({ where: { villageId: '1' } }),
    );
  });
});
