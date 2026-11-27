import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';

import {
  DomainAuditAction,
  DomainAuditEntityType,
} from '../audit/entities/domain-audit-log.entity';
import { RoleName } from '../identity/entities/role.entity';
import { VerificationService } from './verification.service';
import { VerificationStatus } from './verification-workflow';

describe('VerificationService', () => {
  let service: VerificationService;

  let record: {
    id: string;
    sourceId: string | null;
    verification: {
      status: VerificationStatus;
      reviewedByUserId: string | null;
      reviewedAt: Date | null;
      rejectionReason: string | null;
    };
  };

  let findOne: jest.Mock;
  let save: jest.Mock;
  let exists: jest.Mock;
  let auditRecord: jest.Mock;
  let transaction: jest.Mock;
  let query: jest.Mock;

  const editor = [RoleName.Editor];
  const admin = [RoleName.Admin];
  const viewer = [RoleName.Viewer];

  beforeEach(() => {
    record = {
      id: '10',
      sourceId: '5',
      verification: {
        status: VerificationStatus.Draft,
        reviewedByUserId: null,
        reviewedAt: null,
        rejectionReason: null,
      },
    };

    findOne = jest.fn().mockResolvedValue(record);
    save = jest
      .fn()
      .mockImplementation((value: unknown) => Promise.resolve(value));
    exists = jest.fn().mockResolvedValue(true);
    auditRecord = jest.fn().mockResolvedValue({ id: '100' });
    query = jest.fn().mockResolvedValue([]);

    const manager = {
      getRepository: jest.fn().mockReturnValue({
        findOne,
        save,
      }),
      exists,
      query,
    };

    transaction = jest.fn(
      async (callback: (manager: unknown) => Promise<unknown>) =>
        callback(manager),
    );

    service = new VerificationService(
      { transaction } as unknown as DataSource,
      { record: auditRecord },
    );
  });

  it('allows EDITOR to submit a draft', async () => {
    const result = await service.transition(
      'population',
      '10',
      'SUBMIT',
      '20',
      editor,
    );

    expect(result.status).toBe(VerificationStatus.PendingReview);
    expect(save).toHaveBeenCalledTimes(1);
    expect(auditRecord).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        actorUserId: '20',
        entityType: DomainAuditEntityType.PopulationRecord,
        action: DomainAuditAction.Submit,
        changes: {
          previousStatus: VerificationStatus.Draft,
          newStatus: VerificationStatus.PendingReview,
        },
      }),
    );
  });

  it('allows ADMIN to verify a submitted record with a source', async () => {
    record.verification.status = VerificationStatus.PendingReview;

    const result = await service.transition(
      'population',
      '10',
      'VERIFY',
      '30',
      admin,
    );

    expect(result.status).toBe(VerificationStatus.Verified);
    expect(result.reviewedByUserId).toBe('30');
    expect(result.reviewedAt).toBeInstanceOf(Date);
    expect(exists).toHaveBeenCalledTimes(1);
    expect(auditRecord).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: DomainAuditAction.Verify,
        changes: {
          previousStatus: VerificationStatus.PendingReview,
          newStatus: VerificationStatus.Verified,
        },
      }),
    );
  });

  it('blocks ordinary verification for an unresolved population conflict', async () => {
    record.verification.status = VerificationStatus.PendingReview;
    query.mockResolvedValue([{ status: 'UNRESOLVED', acceptedClaimId: null }]);

    await expect(
      service.transition('population', '10', 'VERIFY', '30', admin),
    ).rejects.toThrow('Population claim belongs to an unresolved conflict');

    expect(save).not.toHaveBeenCalled();
    expect(auditRecord).not.toHaveBeenCalled();
  });

  it('allows ADMIN to reject with a reason', async () => {
    record.verification.status = VerificationStatus.PendingReview;

    const result = await service.transition(
      'events',
      '10',
      'REJECT',
      '30',
      admin,
      'Missing supporting evidence',
    );

    expect(result.status).toBe(VerificationStatus.Rejected);
    expect(result.rejectionReason).toBe('Missing supporting evidence');
    expect(auditRecord).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        entityType: DomainAuditEntityType.HistoricalEvent,
        action: DomainAuditAction.Reject,
        changes: {
          previousStatus: VerificationStatus.PendingReview,
          newStatus: VerificationStatus.Rejected,
          rejectionReason: 'Missing supporting evidence',
        },
      }),
    );
  });

  it('allows EDITOR to revise a rejected record', async () => {
    record.verification.status = VerificationStatus.Rejected;
    record.verification.reviewedByUserId = '30';
    record.verification.reviewedAt = new Date();
    record.verification.rejectionReason = 'Needs revision';

    const result = await service.transition(
      'heritage',
      '10',
      'REVISE',
      '20',
      editor,
    );

    expect(result.status).toBe(VerificationStatus.Draft);
    expect(result.reviewedByUserId).toBeNull();
    expect(result.reviewedAt).toBeNull();
    expect(result.rejectionReason).toBeNull();
    expect(auditRecord).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: DomainAuditAction.Revise,
      }),
    );
  });

  it('forbids VIEWER from submitting', async () => {
    await expect(
      service.transition('population', '10', 'SUBMIT', '40', viewer),
    ).rejects.toThrow(ForbiddenException);

    expect(transaction).not.toHaveBeenCalled();
    expect(auditRecord).not.toHaveBeenCalled();
  });

  it('forbids EDITOR from verifying', async () => {
    record.verification.status = VerificationStatus.PendingReview;

    await expect(
      service.transition('population', '10', 'VERIFY', '20', editor),
    ).rejects.toThrow(ForbiddenException);

    expect(transaction).not.toHaveBeenCalled();
  });

  it('forbids EDITOR from rejecting', async () => {
    record.verification.status = VerificationStatus.PendingReview;

    await expect(
      service.transition('population', '10', 'REJECT', '20', editor, 'Reason'),
    ).rejects.toThrow(ForbiddenException);

    expect(transaction).not.toHaveBeenCalled();
  });

  it('rejects verification without a structured source', async () => {
    record.verification.status = VerificationStatus.PendingReview;
    record.sourceId = null;

    await expect(
      service.transition('population', '10', 'VERIFY', '30', admin),
    ).rejects.toThrow(BadRequestException);

    expect(save).not.toHaveBeenCalled();
    expect(auditRecord).not.toHaveBeenCalled();
  });

  it('rejects verification when the source does not exist', async () => {
    record.verification.status = VerificationStatus.PendingReview;
    exists.mockResolvedValue(false);

    await expect(
      service.transition('population', '10', 'VERIFY', '30', admin),
    ).rejects.toThrow(BadRequestException);

    expect(save).not.toHaveBeenCalled();
  });

  it('forbids verifying a draft directly', async () => {
    await expect(
      service.transition('population', '10', 'VERIFY', '30', admin),
    ).rejects.toThrow(ConflictException);

    expect(save).not.toHaveBeenCalled();
  });

  it('forbids resubmitting a verified record', async () => {
    record.verification.status = VerificationStatus.Verified;

    await expect(
      service.transition('population', '10', 'SUBMIT', '20', editor),
    ).rejects.toThrow(ConflictException);

    expect(save).not.toHaveBeenCalled();
  });

  it('requires a rejection reason', async () => {
    record.verification.status = VerificationStatus.PendingReview;

    await expect(
      service.transition('population', '10', 'REJECT', '30', admin),
    ).rejects.toThrow(BadRequestException);

    expect(transaction).not.toHaveBeenCalled();
  });

  it('rejects a non-existent record', async () => {
    findOne.mockResolvedValue(null);

    await expect(
      service.transition('population', '999', 'SUBMIT', '20', editor),
    ).rejects.toThrow(NotFoundException);

    expect(save).not.toHaveBeenCalled();
    expect(auditRecord).not.toHaveBeenCalled();
  });

  it('uses a pessimistic lock during transitions', async () => {
    await service.transition('population', '10', 'SUBMIT', '20', editor);

    expect(findOne).toHaveBeenCalledWith({
      where: { id: '10' },
      lock: { mode: 'pessimistic_write' },
    });
  });

  it('propagates audit failures instead of reporting success', async () => {
    auditRecord.mockRejectedValue(new Error('Audit write failed'));

    await expect(
      service.transition('population', '10', 'SUBMIT', '20', editor),
    ).rejects.toThrow('Audit write failed');

    expect(transaction).toHaveBeenCalledTimes(1);
  });
});
