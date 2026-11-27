import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';

export enum AuditAction {
  UserStatusChanged = 'USER_STATUS_CHANGED',
  UserRoleAssigned = 'USER_ROLE_ASSIGNED',
  UserRoleRemoved = 'USER_ROLE_REMOVED',
}

@Entity({ name: 'audit_logs' })
export class AuditLog {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id!: string;

  @Column({ name: 'actor_user_id', type: 'bigint' })
  actorUserId!: string;

  @Column({ name: 'target_user_id', type: 'bigint' })
  targetUserId!: string;

  @Column({ type: 'text' })
  action!: AuditAction;

  @Column({ type: 'jsonb', default: {} })
  details!: Record<string, unknown>;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
