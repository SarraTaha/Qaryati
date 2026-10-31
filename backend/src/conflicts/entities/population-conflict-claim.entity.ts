import {
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { PopulationRecord } from '../../population/population-record.entity';
import { PopulationConflict } from './population-conflict.entity';

@Entity({ name: 'population_conflict_claims' })
export class PopulationConflictClaim {
  @PrimaryColumn({ name: 'conflict_id', type: 'bigint' }) conflictId!: string;
  @PrimaryColumn({ name: 'population_record_id', type: 'bigint' })
  populationRecordId!: string;
  @ManyToOne(() => PopulationConflict, (conflict) => conflict.claims, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'conflict_id' })
  conflict?: PopulationConflict;
  @ManyToOne(() => PopulationRecord, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'population_record_id' })
  populationRecord?: PopulationRecord;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
