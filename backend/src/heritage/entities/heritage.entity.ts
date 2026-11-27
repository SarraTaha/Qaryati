import {
  Column,
  Entity,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Source } from '../../sources/entities/source.entity';
import { VerificationFields } from '../../verification/verification-fields';

@Entity({ name: 'village_cultural_heritage' })
export class CulturalHeritage {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id!: string;

  @Column({ name: 'village_id', type: 'bigint' })
  villageId!: string;

  @Column({ name: 'title', type: 'text' })
  title!: string;

  @Column({ name: 'heritage_type', type: 'text' })
  heritageType!: string;

  @Column({ name: 'description', type: 'text' })
  description!: string;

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
