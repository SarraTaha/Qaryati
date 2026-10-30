import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export enum DomainAuditAction {
  Create = 'CREATE',
  Update = 'UPDATE',
  Delete = 'DELETE',
  Submit = 'SUBMIT',
  Verify = 'VERIFY',
  Reject = 'REJECT',
  Revise = 'REVISE',
  Detect = 'DETECT',
  Resolve = 'RESOLVE',
  Reopen = 'REOPEN',
}

export enum DomainAuditEntityType {
  Village = 'VILLAGE',
  PopulationRecord = 'POPULATION_RECORD',
  Source = 'SOURCE',
  HistoricalEvent = 'HISTORICAL_EVENT',
  VillageHistory = 'VILLAGE_HISTORY',
  Heritage = 'HERITAGE',
  Landmark = 'LANDMARK',
  AgriculturalProduct = 'AGRICULTURAL_PRODUCT',
  EconomicActivity = 'ECONOMIC_ACTIVITY',
  CommunityFacility = 'COMMUNITY_FACILITY',
  PopulationConflict = 'POPULATION_CONFLICT',
}

@Entity({ name: 'domain_audit_logs' })
@Index('IDX_domain_audit_logs_entity', ['entityType', 'entityId'])
@Index('IDX_domain_audit_logs_actor', ['actorUserId'])
export class DomainAuditLog {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id!: string;

  @Column({ name: 'actor_user_id', type: 'bigint' })
  actorUserId!: string;

  @Column({ name: 'entity_type', type: 'text' })
  entityType!: DomainAuditEntityType;

  @Column({ name: 'entity_id', type: 'bigint' })
  entityId!: string;

  @Column({ type: 'text' })
  action!: DomainAuditAction;

  @Column({ type: 'jsonb', default: {} })
  changes!: Record<string, unknown>;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
