import {
  Column,
  JoinColumn,
  ManyToOne,
  Entity,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Source } from '../../sources/entities/source.entity';
import { VerificationFields } from '../../verification/verification-fields';

@Entity({ name: 'village_historical_events' })
export class HistoricalEvent {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id!: string;

  @Column({ name: 'village_id', type: 'bigint' })
  villageId!: string;

  @Column({ name: 'title', type: 'text' })
  title!: string;

  @Column({ name: 'description', type: 'text' })
  description!: string;

  @Column({ name: 'event_date', type: 'date', nullable: true })
  eventDate!: string | null;

  @Column({ name: 'reference_year', type: 'integer', nullable: true })
  referenceYear!: number | null;

  @Column({ name: 'date_description', type: 'text', nullable: true })
  dateDescription!: string | null;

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
