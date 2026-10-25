import { Injectable } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import {
  DomainAuditAction,
  DomainAuditEntityType,
  DomainAuditLog,
} from './entities/domain-audit-log.entity';

export interface RecordDomainAuditInput {
  actorUserId: string;
  entityType: DomainAuditEntityType;
  entityId: string;
  action: DomainAuditAction;
  changes: Record<string, unknown>;
}

@Injectable()
export class DomainAuditService {
  async record(
    manager: EntityManager,
    input: RecordDomainAuditInput,
  ): Promise<DomainAuditLog> {
    const auditLog = manager.create(DomainAuditLog, {
      actorUserId: input.actorUserId,
      entityType: input.entityType,
      entityId: input.entityId,
      action: input.action,
      changes: input.changes,
    });

    return manager.save(DomainAuditLog, auditLog);
  }
}
