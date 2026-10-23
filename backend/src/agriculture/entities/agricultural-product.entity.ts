
import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Village } from '../../villages/entities/village.entity';

@Entity({ name: 'agricultural_products' })
export class AgriculturalProduct {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id!: string;

  @Column({ name: 'village_id', type: 'bigint' })
  villageId!: string;

  @ManyToOne(() => Village, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'village_id' })
  village?: Village;

  @Column({ name: 'name_ar', type: 'text' })
  nameAr!: string;

  @Column({ name: 'name_en', type: 'text', nullable: true })
  nameEn!: string | null;

  @Column({ type: 'text', nullable: true })
  description!: string | null;
    @Column({ name: 'source_reference', type: 'text', nullable: true })
  sourceReference!: string | null;
}
