import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager, EntityTarget } from 'typeorm';

import { DomainAuditService } from '../audit/domain-audit.service';
import {
  DomainAuditAction,
  DomainAuditEntityType,
} from '../audit/entities/domain-audit-log.entity';
import { RoleName } from '../identity/entities/role.entity';
import { Source } from '../sources/entities/source.entity';
import { PopulationRecord } from '../population/population-record.entity';
import { VillageHistory } from '../history/entities/village-history.entity';
import { HistoricalEvent } from '../events/entities/events.entity';
import { CulturalHeritage } from '../heritage/entities/heritage.entity';
import { Landmark } from '../landmarks/entities/landmarks.entity';

import { VerificationFields } from './verification-fields';
import {
  InvalidVerificationTransitionError,
  transitionVerificationStatus,
  VerificationAction,
  VerificationStatus,
} from './verification-workflow';

export type VerifiableResource =
  | 'population'
  | 'history'
  | 'events'
  | 'heritage'
  | 'landmarks';

type VerifiableEntity = {
  id: string;
  sourceId: string | null;
  verification: VerificationFields;
};

@Injectable()
export class VerificationService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly domainAudit: DomainAuditService,
  ) {}

  async transition(
    resource: VerifiableResource,
    id: string,
    action: VerificationAction,
    actorUserId: string,
    roles: RoleName[],
    rejectionReason?: string,
  ): Promise<{
    id: string;
    status: VerificationStatus;
    reviewedByUserId: string | null;
    reviewedAt: Date | null;
    rejectionReason: string | null;
  }> {
    this.checkPermission(action, roles);

    const reason = rejectionReason?.trim();

    if (action === 'REJECT' && !reason) {
      throw new BadRequestException('Rejection reason is required');
    }

    if (action !== 'REJECT' && rejectionReason !== undefined) {
      throw new BadRequestException(
        'Rejection reason is only allowed for REJECT',
      );
    }

    const { entity, auditType } = this.getResourceConfig(resource);

    return this.dataSource.transaction(async (manager) => {
      return this.updateWithinTransaction(
        manager,
        entity,
        auditType,
        id,
        action,
        actorUserId,
        reason,
      );
    });
  }

  private async updateWithinTransaction(
    manager: EntityManager,
    entity: EntityTarget<VerifiableEntity>,
    auditType: DomainAuditEntityType,
    id: string,
    action: VerificationAction,
    actorUserId: string,
    reason?: string,
  ) {
    const repository = manager.getRepository(entity);

    // Lock the record so concurrent reviews cannot race.
    const record = await repository.findOne({
      where: { id },
      lock: { mode: 'pessimistic_write' },
    });

    if (!record) {
      throw new NotFoundException('Record not found');
    }

    const previousStatus = record.verification.status;

    let nextStatus: VerificationStatus;

    try {
      nextStatus = transitionVerificationStatus(previousStatus, action);
    } catch (error) {
      if (error instanceof InvalidVerificationTransitionError) {
        throw new ConflictException(error.message);
      }

      throw error;
    }

    if (action === 'VERIFY') {
      if (auditType === DomainAuditEntityType.PopulationRecord) {
        const conflictRows: unknown = await manager.query(
          `SELECT pc.status, pc.accepted_claim_id::text AS "acceptedClaimId"
           FROM population_conflict_claims pcc
           JOIN population_conflicts pc ON pc.id = pcc.conflict_id
           WHERE pcc.population_record_id = $1::bigint`,
          [record.id],
        );
        const populationConflict = (
          conflictRows as Array<{
            status: 'UNRESOLVED' | 'RESOLVED';
            acceptedClaimId: string | null;
          }>
        )[0];
        if (populationConflict?.status === 'UNRESOLVED') {
          throw new ConflictException(
            'Population claim belongs to an unresolved conflict',
          );
        }
        if (
          populationConflict?.status === 'RESOLVED' &&
          populationConflict.acceptedClaimId !== record.id
        ) {
          throw new ConflictException(
            'Only the accepted population claim may be verified',
          );
        }
      }
      if (!record.sourceId) {
        throw new BadRequestException(
          'A structured source is required before verification',
        );
      }

      const sourceExists = await manager.exists(Source, {
        where: { id: record.sourceId },
      });

      if (!sourceExists) {
        throw new BadRequestException('Referenced source does not exist');
      }
    }

    record.verification.status = nextStatus;

    if (action === 'VERIFY' || action === 'REJECT') {
      record.verification.reviewedByUserId = actorUserId;
      record.verification.reviewedAt = new Date();
      record.verification.rejectionReason =
        action === 'REJECT' ? reason! : null;
    } else {
      record.verification.reviewedByUserId = null;
      record.verification.reviewedAt = null;
      record.verification.rejectionReason = null;
    }

    await repository.save(record);

    // Both updates happen in the same database transaction.
    await this.domainAudit.record(manager, {
      actorUserId,
      entityType: auditType,
      entityId: record.id,
      action: this.getAuditAction(action),
      changes: {
        previousStatus,
        newStatus: nextStatus,
        ...(action === 'REJECT' ? { rejectionReason: reason } : {}),
      },
    });

    return {
      id: record.id,
      status: nextStatus,
      reviewedByUserId: record.verification.reviewedByUserId,
      reviewedAt: record.verification.reviewedAt,
      rejectionReason: record.verification.rejectionReason,
    };
  }

  private checkPermission(action: VerificationAction, roles: RoleName[]): void {
    const isAdmin = roles.includes(RoleName.Admin);
    const isEditor = roles.includes(RoleName.Editor);

    if (action === 'VERIFY' || action === 'REJECT') {
      if (!isAdmin) {
        throw new ForbiddenException('Only ADMIN can verify or reject records');
      }

      return;
    }

    if (!isAdmin && !isEditor) {
      throw new ForbiddenException('EDITOR or ADMIN role required');
    }
  }

  private getAuditAction(action: VerificationAction): DomainAuditAction {
    switch (action) {
      case 'SUBMIT':
        return DomainAuditAction.Submit;
      case 'VERIFY':
        return DomainAuditAction.Verify;
      case 'REJECT':
        return DomainAuditAction.Reject;
      case 'REVISE':
        return DomainAuditAction.Revise;
    }
  }

  private getResourceConfig(resource: VerifiableResource): {
    entity: EntityTarget<VerifiableEntity>;
    auditType: DomainAuditEntityType;
  } {
    switch (resource) {
      case 'population':
        return {
          entity: PopulationRecord,
          auditType: DomainAuditEntityType.PopulationRecord,
        };
      case 'history':
        return {
          entity: VillageHistory,
          auditType: DomainAuditEntityType.VillageHistory,
        };
      case 'events':
        return {
          entity: HistoricalEvent,
          auditType: DomainAuditEntityType.HistoricalEvent,
        };
      case 'heritage':
        return {
          entity: CulturalHeritage,
          auditType: DomainAuditEntityType.Heritage,
        };
      case 'landmarks':
        return {
          entity: Landmark,
          auditType: DomainAuditEntityType.Landmark,
        };
    }
  }
}
