import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Village } from './village.entity';

export enum VillageNameType {
  Alternative = 'ALTERNATIVE',
  Historical = 'HISTORICAL',
  Transliteration = 'TRANSLITERATION',
  Former = 'FORMER',
}

@Entity({ name: 'village_alternative_names' })
export class VillageAlternativeName {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id!: string;

  @Column({ name: 'village_id', type: 'bigint' })
  villageId!: string;

  @ManyToOne(() => Village, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'village_id' })
  village?: Village;

  @Column({ type: 'text' })
  name!: string;

  @Column({ name: 'name_type', type: 'text' })
  nameType!: VillageNameType;

  @Column({
    name: 'language_code',
    type: 'varchar',
    length: 10,
    nullable: true,
  })
  languageCode!: string | null;

  @Column({ name: 'source_reference', type: 'text', nullable: true })
  sourceReference!: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
