import { ConflictException } from '@nestjs/common';
/* eslint-disable @typescript-eslint/no-unsafe-return, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unnecessary-type-assertion */
import { PopulationRecord } from '../population/population-record.entity';
import { VerificationStatus } from '../verification/verification-workflow';
import { PopulationConflictClaim } from './entities/population-conflict-claim.entity';
import {
  PopulationConflict,
  PopulationConflictStatus,
} from './entities/population-conflict.entity';
import { PopulationConflictsService } from './population-conflicts.service';

describe('PopulationConflictsService', () => {
  const audit = { record: jest.fn().mockResolvedValue({ id: '90' }) };

  beforeEach(() => jest.clearAllMocks());

  it('does not confuse equal values from different sources with a conflict', async () => {
    const manager = {
      query: jest.fn().mockResolvedValue([]),
      find: jest.fn().mockResolvedValue([
        { id: '1', population: 1000 },
        { id: '2', population: 1000 },
      ]),
    };
    const service = new PopulationConflictsService({} as never, audit as never);

    await expect(
      service.detectWithinTransaction(manager as never, '5', 2020, '7'),
    ).resolves.toBeNull();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('detects different population values and preserves every claim', async () => {
    const records = [
      { id: '1', population: 1000 },
      { id: '2', population: 1200 },
    ];
    const insert = jest.fn().mockResolvedValue(undefined);
    const manager = {
      query: jest.fn().mockResolvedValue([]),
      find: jest.fn().mockResolvedValue(records),
      findOne: jest.fn().mockResolvedValue(null),
      create: jest.fn((_entity, value) => value),
      save: jest.fn((_entity, value) =>
        Promise.resolve({ ...value, id: '10' }),
      ),
      createQueryBuilder: jest.fn(() => ({
        insert: () => ({
          into: () => ({
            values: (values: unknown) => ({
              orIgnore: () => ({ execute: () => insert(values) }),
            }),
          }),
        }),
      })),
    };
    const service = new PopulationConflictsService({} as never, audit as never);

    const result = await service.detectWithinTransaction(
      manager as never,
      '5',
      2020,
      '7',
    );

    expect(result?.id).toBe('10');
    expect(insert).toHaveBeenCalledWith([
      { conflictId: '10', populationRecordId: '1' },
      { conflictId: '10', populationRecordId: '2' },
    ]);
    expect(audit.record).toHaveBeenCalledWith(
      manager,
      expect.objectContaining({ action: 'DETECT', entityId: '10' }),
    );
  });

  it('serializes resolution and rejects a second resolution attempt', async () => {
    const conflict = {
      id: '10',
      villageId: '5',
      referenceYear: 2020,
      status: PopulationConflictStatus.Unresolved,
      acceptedClaimId: null,
      resolutionNote: null,
      resolvedByUserId: null,
      resolvedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    } as PopulationConflict;
    const records = [
      {
        id: '1',
        sourceId: '20',
        verification: { status: VerificationStatus.PendingReview },
      },
      {
        id: '2',
        sourceId: '21',
        verification: { status: VerificationStatus.Verified },
      },
    ] as PopulationRecord[];
    const manager = {
      findOne: jest
        .fn()
        .mockImplementation((entity) =>
          Promise.resolve(entity === PopulationConflict ? conflict : null),
        ),
      find: jest.fn().mockImplementation((entity) =>
        Promise.resolve(
          entity === PopulationConflictClaim
            ? [
                { conflictId: '10', populationRecordId: '1' },
                { conflictId: '10', populationRecordId: '2' },
              ]
            : records,
        ),
      ),
      save: jest.fn((_entity, value) => Promise.resolve(value)),
    };
    const queryBuilder = {
      innerJoin: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue(records),
    };
    const dataSource = {
      transaction: jest.fn((callback) => callback(manager)),
      getRepository: jest.fn(() => ({
        findOneBy: jest.fn().mockResolvedValue(conflict),
        createQueryBuilder: jest.fn(() => queryBuilder),
      })),
    };
    const service = new PopulationConflictsService(
      dataSource as never,
      audit as never,
    );

    const resolved = await service.resolve(
      '10',
      { acceptedClaimId: '1', resolutionNote: 'Best supported census.' },
      '7',
    );

    expect(resolved.acceptedClaimId).toBe('1');
    expect(records[0].verification.status).toBe(VerificationStatus.Verified);
    expect(records[1].verification.status).toBe(VerificationStatus.Rejected);
    expect(audit.record).toHaveBeenCalledWith(
      manager,
      expect.objectContaining({ action: 'RESOLVE', actorUserId: '7' }),
    );
    await expect(
      service.resolve(
        '10',
        { acceptedClaimId: '2', resolutionNote: 'Second decision.' },
        '8',
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});
