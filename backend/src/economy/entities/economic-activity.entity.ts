import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Village } from '../../villages/entities/village.entity';

export enum EconomicActivityType {
  LOCAL_INDUSTRY = 'LOCAL_INDUSTRY',
  TRADITIONAL_CRAFT = 'TRADITIONAL_CRAFT',
  TRADE = 'TRADE',
  TOURISM = 'TOURISM',
  SERVICES = 'SERVICES',
  OTHER = 'OTHER',
}

@Entity('village_economic_activities')
export class EconomicActivity {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id!: string;

  @Column({ name: 'village_id', type: 'bigint' })
  villageId!: string;

  @ManyToOne(() => Village, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'village_id' })
  village?: Village;

  @Column({ name: 'name_ar', type: 'text' })
  nameAr!: string;

  @Column({ name: 'name_en', type: 'text', nullable: true })
  nameEn!: string | null;

  @Column({ name: 'activity_type', type: 'text' })
  activityType!: EconomicActivityType;

  @Column({ type: 'text', nullable: true })
  description!: string | null;

  @Column({ name: 'source_reference', type: 'text', nullable: true })
  sourceReference!: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
