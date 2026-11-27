import { DataSource, Repository } from 'typeorm';
import { VillagesService } from '../villages/villages.service';
import { PopulationRecord } from './population-record.entity';
import { PopulationService } from './population.service';
import { VerificationStatus } from '../verification/verification-workflow';
describe('PopulationService', () => {
  let service: PopulationService;
  let records: {
    findOneBy: jest.Mock;
  };
  let villagesService: {
    existsById: jest.Mock;
  };
  let dataSource: {
    transaction: jest.Mock;
  };
  let domainAudit: {
    record: jest.Mock;
  };
  let conflicts: {
    detectWithinTransaction: jest.Mock;
  };

  const dto = {
    referenceYear: 2020,
    population: 1500,
    sourceReference: 'PCBS Census Report',
  };

  const savedRecord = {
    id: '10',
    villageId: '5',
    ...dto,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    verification: {
      status: VerificationStatus.Draft,
      reviewedByUserId: null,
      reviewedAt: null,
      rejectionReason: null,
    },
  };

  beforeEach(() => {
    records = {
      findOneBy: jest.fn().mockResolvedValue(null),
    };

    villagesService = {
      existsById: jest.fn().mockResolvedValue(true),
    };

    domainAudit = {
      record: jest.fn().mockResolvedValue({ id: '1' }),
    };
    conflicts = {
      detectWithinTransaction: jest.fn().mockResolvedValue(null),
    };

    dataSource = {
      transaction: jest.fn(
        (
          callback: (manager: {
            create: (
              _entity: typeof PopulationRecord,
              value: Partial<PopulationRecord>,
            ) => Partial<PopulationRecord>;
            save: (
              _entity: typeof PopulationRecord,
              value: Partial<PopulationRecord>,
            ) => Promise<PopulationRecord>;
          }) => Promise<PopulationRecord>,
        ) => {
          const manager = {
            create: (
              _entity: typeof PopulationRecord,
              value: Partial<PopulationRecord>,
            ) => value,
            save: async (
              _entity: typeof PopulationRecord,
              value: Partial<PopulationRecord>,
            ): Promise<PopulationRecord> =>
              Promise.resolve({
                ...savedRecord,
                ...value,
                sourceId: value.sourceId ?? null,
              }),
          };
          return callback(manager);
        },
      ),
    };
    service = new PopulationService(
      records as unknown as Repository<PopulationRecord>,
      villagesService as unknown as VillagesService,
      dataSource as unknown as DataSource,
      domainAudit,
      conflicts as never,
    );
  });

  it('creates a population record and audits its provenance in one transaction', async () => {
    const result = await service.create('5', dto, '42');

    expect(result.id).toBe('10');
    expect(result.sourceReference).toBe(dto.sourceReference);
    expect(villagesService.existsById).toHaveBeenCalledWith('5');
    expect(records.findOneBy).toHaveBeenCalledWith({
      villageId: '5',
      referenceYear: 2020,
      sourceReference: 'PCBS Census Report',
    });
    expect(dataSource.transaction).toHaveBeenCalledTimes(1);
    expect(domainAudit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.any(Function) as unknown,
        save: expect.any(Function) as unknown,
      }),
      expect.objectContaining({
        actorUserId: '42',
        entityType: 'POPULATION_RECORD',
        entityId: '10',
        action: 'CREATE',
        changes: {
          villageId: '5',
          referenceYear: 2020,
          population: 1500,
          sourceReference: 'PCBS Census Report',
          sourceId: null,
        },
      }),
    );
    expect(conflicts.detectWithinTransaction).toHaveBeenCalledWith(
      expect.anything(),
      '5',
      2020,
      '42',
    );
  });
  it('rejects duplicate village, year, and source without writing or auditing', async () => {
    records.findOneBy.mockResolvedValue(savedRecord);

    await expect(service.create('5', dto, '42')).rejects.toThrow(
      'Population record for this village, year, and source already exists',
    );

    expect(dataSource.transaction).not.toHaveBeenCalled();
    expect(domainAudit.record).not.toHaveBeenCalled();
  });
  it('rejects population creation when audit recording fails', async () => {
    domainAudit.record.mockRejectedValue(new Error('Audit write failed'));

    await expect(service.create('5', dto, '42')).rejects.toThrow(
      'Audit write failed',
    );

    expect(dataSource.transaction).toHaveBeenCalledTimes(1);
    expect(domainAudit.record).toHaveBeenCalledTimes(1);
  });
  it('allows a different source for the same village and year', async () => {
    const otherSourceDto = {
      referenceYear: 2020,
      population: 1600,
      sourceReference: 'Local Municipality Report',
    };

    const result = await service.create('5', otherSourceDto, '42');

    expect(records.findOneBy).toHaveBeenCalledWith({
      villageId: '5',
      referenceYear: 2020,
      sourceReference: 'Local Municipality Report',
    });
    expect(dataSource.transaction).toHaveBeenCalledTimes(1);
    expect(domainAudit.record).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        actorUserId: '42',
        changes: expect.objectContaining({
          referenceYear: 2020,
          sourceReference: 'Local Municipality Report',
        }) as unknown,
      }),
    );
    expect(result.id).toBe('10');
  });
});
