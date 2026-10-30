import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { User } from '../../identity/entities/user.entity';
import { PopulationRecord } from '../../population/population-record.entity';
import { Village } from '../../villages/entities/village.entity';
import { PopulationConflictClaim } from './population-conflict-claim.entity';

export enum PopulationConflictStatus {
  Unresolved = 'UNRESOLVED',
  Resolved = 'RESOLVED',
}

@Entity({ name: 'population_conflicts' })
export class PopulationConflict {
  @PrimaryGeneratedColumn({ type: 'bigint' }) id!: string;
  @Column({ name: 'village_id', type: 'bigint' }) villageId!: string;
  @ManyToOne(() => Village, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'village_id' })
  village?: Village;
  @Column({ name: 'reference_year', type: 'integer' }) referenceYear!: number;
  @Column({ type: 'text', default: PopulationConflictStatus.Unresolved })
  status!: PopulationConflictStatus;
  @Column({ name: 'accepted_claim_id', type: 'bigint', nullable: true })
  acceptedClaimId!: string | null;
  @ManyToOne(() => PopulationRecord, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'accepted_claim_id' })
  acceptedClaim?: PopulationRecord | null;
  @Column({ name: 'resolution_note', type: 'text', nullable: true })
  resolutionNote!: string | null;
  @Column({ name: 'resolved_by_user_id', type: 'bigint', nullable: true })
  resolvedByUserId!: string | null;
  @ManyToOne(() => User, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'resolved_by_user_id' })
  resolvedBy?: User | null;
  @Column({ name: 'resolved_at', type: 'timestamptz', nullable: true })
  resolvedAt!: Date | null;
  @OneToMany(() => PopulationConflictClaim, (claim) => claim.conflict)
  claims?: PopulationConflictClaim[];
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
