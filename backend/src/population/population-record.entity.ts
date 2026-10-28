import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Village } from '../villages/entities/village.entity';
import { Source } from '../sources/entities/source.entity';
import { VerificationFields } from '../verification/verification-fields';

@Entity({ name: 'population_records' })
@Index('IDX_population_records_village_year', ['villageId', 'referenceYear'])
@Index(
  'uq_population_records_village_year_source',
  ['villageId', 'referenceYear', 'sourceReference'],
  { unique: true },
)
@Check('CHK_population_records_population_positive', '"population" > 0')
@Check(
  'chk_population_records_reference_year',
  '"reference_year" BETWEEN 1800 AND 2100',
)
export class PopulationRecord {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id!: string;

  @Column({ name: 'village_id', type: 'bigint' })
  villageId!: string;

  @ManyToOne(() => Village, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'village_id' })
  village?: Village;

  @Column({ name: 'reference_year', type: 'integer' })
  referenceYear!: number;

  @Column({ type: 'integer' })
  population!: number;

  @Column({ name: 'source_reference', type: 'text' })
  sourceReference!: string;

  @Column({ name: 'source_id', type: 'bigint', nullable: true })
  sourceId!: string | null;

  @ManyToOne(() => Source, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'source_id' })
  source?: Source | null;

  @Column(() => VerificationFields, { prefix: false })
  verification!: VerificationFields;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
