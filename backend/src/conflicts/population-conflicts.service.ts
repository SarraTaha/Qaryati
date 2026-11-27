import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager, In } from 'typeorm';
import { DomainAuditService } from '../audit/domain-audit.service';
import {
  DomainAuditAction,
  DomainAuditEntityType,
} from '../audit/entities/domain-audit-log.entity';
import { PopulationRecord } from '../population/population-record.entity';
import { VerificationStatus } from '../verification/verification-workflow';
import { ResolvePopulationConflictDto } from './dto/resolve-population-conflict.dto';
import { PopulationConflictClaim } from './entities/population-conflict-claim.entity';
import {
  PopulationConflict,
  PopulationConflictStatus,
} from './entities/population-conflict.entity';

export interface PopulationConflictView {
  id: string;
  villageId: string;
  referenceYear: number;
  status: PopulationConflictStatus;
  acceptedClaimId: string | null;
  resolutionNote: string | null;
  resolvedByUserId: string | null;
  resolvedAt: Date | null;
  claims: PopulationRecord[];
  createdAt: Date;
  updatedAt: Date;
}

@Injectable()
export class PopulationConflictsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly domainAudit: DomainAuditService,
  ) {}

  async detectWithinTransaction(
    manager: EntityManager,
    villageId: string,
    referenceYear: number,
    actorUserId: string,
  ): Promise<PopulationConflict | null> {
    // Serialize detection for one logical fact across concurrent create requests.
    await manager.query(
      'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
      [`population:${villageId}:${referenceYear}`],
    );
    const records = await manager.find(PopulationRecord, {
      where: { villageId, referenceYear },
      order: { id: 'ASC' },
    });
    if (new Set(records.map((record) => record.population)).size < 2) {
      return null;
    }

    let conflict = await manager.findOne(PopulationConflict, {
      where: { villageId, referenceYear },
      lock: { mode: 'pessimistic_write' },
    });
    const isNew = !conflict;
    const wasResolved = conflict?.status === PopulationConflictStatus.Resolved;

    if (!conflict) {
      conflict = await manager.save(
        PopulationConflict,
        manager.create(PopulationConflict, {
          villageId,
          referenceYear,
          status: PopulationConflictStatus.Unresolved,
          acceptedClaimId: null,
          resolutionNote: null,
          resolvedByUserId: null,
          resolvedAt: null,
        }),
      );
    } else if (wasResolved) {
      conflict.status = PopulationConflictStatus.Unresolved;
      conflict.acceptedClaimId = null;
      conflict.resolutionNote = null;
      conflict.resolvedByUserId = null;
      conflict.resolvedAt = null;
      conflict = await manager.save(PopulationConflict, conflict);
    }

    await manager
      .createQueryBuilder()
      .insert()
      .into(PopulationConflictClaim)
      .values(
        records.map((record) => ({
          conflictId: conflict.id,
          populationRecordId: record.id,
        })),
      )
      .orIgnore()
      .execute();

    if (isNew || wasResolved) {
      await this.domainAudit.record(manager, {
        actorUserId,
        entityType: DomainAuditEntityType.PopulationConflict,
        entityId: conflict.id,
        action: isNew ? DomainAuditAction.Detect : DomainAuditAction.Reopen,
        changes: {
          villageId,
          referenceYear,
          claimIds: records.map((record) => record.id),
          competingValues: [
            ...new Set(records.map((record) => record.population)),
          ],
        },
      });
    }

    return conflict;
  }

  async listUnresolved(): Promise<PopulationConflictView[]> {
    const conflicts = await this.dataSource
      .getRepository(PopulationConflict)
      .find({
        where: { status: PopulationConflictStatus.Unresolved },
        order: { createdAt: 'ASC', id: 'ASC' },
      });
    return Promise.all(conflicts.map((conflict) => this.toView(conflict)));
  }

  async findOne(id: string): Promise<PopulationConflictView> {
    const conflict = await this.dataSource
      .getRepository(PopulationConflict)
      .findOneBy({ id });
    if (!conflict) throw new NotFoundException('Population conflict not found');
    return this.toView(conflict);
  }

  async resolve(
    id: string,
    dto: ResolvePopulationConflictDto,
    actorUserId: string,
  ): Promise<PopulationConflictView> {
    await this.dataSource.transaction(async (manager) => {
      const conflict = await manager.findOne(PopulationConflict, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!conflict)
        throw new NotFoundException('Population conflict not found');
      if (conflict.status !== PopulationConflictStatus.Unresolved) {
        throw new ConflictException('Population conflict is already resolved');
      }

      const memberships = await manager.find(PopulationConflictClaim, {
        where: { conflictId: id },
      });
      const claimIds = memberships.map((claim) => claim.populationRecordId);
      if (!claimIds.includes(dto.acceptedClaimId)) {
        throw new BadRequestException(
          'Accepted claim is not part of this conflict',
        );
      }
      const records = await manager.find(PopulationRecord, {
        where: { id: In(claimIds) },
        lock: { mode: 'pessimistic_write' },
      });
      const accepted = records.find(
        (record) => record.id === dto.acceptedClaimId,
      );
      if (!accepted?.sourceId) {
        throw new BadRequestException(
          'Accepted claim requires a structured source',
        );
      }

      const previousStatuses = records.map((record) => ({
        id: record.id,
        status: record.verification.status,
      }));
      const resolvedAt = new Date();
      for (const record of records) {
        const isAccepted = record.id === accepted.id;
        record.verification.status = isAccepted
          ? VerificationStatus.Verified
          : VerificationStatus.Rejected;
        record.verification.reviewedByUserId = actorUserId;
        record.verification.reviewedAt = resolvedAt;
        record.verification.rejectionReason = isAccepted
          ? null
          : `Rejected by population conflict resolution ${id}`;
      }
      await manager.save(PopulationRecord, records);

      conflict.status = PopulationConflictStatus.Resolved;
      conflict.acceptedClaimId = accepted.id;
      conflict.resolutionNote = dto.resolutionNote.trim();
      conflict.resolvedByUserId = actorUserId;
      conflict.resolvedAt = resolvedAt;
      await manager.save(PopulationConflict, conflict);

      await this.domainAudit.record(manager, {
        actorUserId,
        entityType: DomainAuditEntityType.PopulationConflict,
        entityId: conflict.id,
        action: DomainAuditAction.Resolve,
        changes: {
          acceptedClaimId: accepted.id,
          rejectedClaimIds: claimIds.filter(
            (claimId) => claimId !== accepted.id,
          ),
          resolutionNote: conflict.resolutionNote,
          previousStatuses,
        },
      });
    });
    return this.findOne(id);
  }

  private async toView(
    conflict: PopulationConflict,
  ): Promise<PopulationConflictView> {
    const claims = await this.dataSource
      .getRepository(PopulationRecord)
      .createQueryBuilder('record')
      .innerJoin(
        PopulationConflictClaim,
        'membership',
        'membership.population_record_id = record.id AND membership.conflict_id = :id',
        { id: conflict.id },
      )
      .orderBy('record.id', 'ASC')
      .getMany();
    return { ...conflict, claims };
  }
}
