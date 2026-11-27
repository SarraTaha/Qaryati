import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Governorate } from '../../governorates/entities/governorate.entity';

@Entity({ name: 'villages' })
export class Village {
  /** BIGINT is kept as a string so large values are never rounded. */
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id!: string;

  @Column({ name: 'name_ar', type: 'text' })
  nameAr!: string;

  @Column({ name: 'name_en', type: 'text', nullable: true })
  nameEn!: string | null;
  @Column({ name: 'name_origin', type: 'text', nullable: true })
  nameOrigin!: string | null;
  @Column({ name: 'governorate_id', type: 'bigint' })
  governorateId!: string;

  @ManyToOne(() => Governorate, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'governorate_id' })
  governorate?: Governorate;

  /**
   * numeric(9,6) is returned by the pg driver as a string. We keep it as a
   * string in TypeScript so no precision is lost.
   */
  @Column({
    type: 'numeric',
    precision: 9,
    scale: 6,
    nullable: true,
  })
  latitude!: string | null;

  @Column({
    type: 'numeric',
    precision: 9,
    scale: 6,
    nullable: true,
  })
  longitude!: string | null;

  @Column({ name: 'location_description', type: 'text', nullable: true })
  locationDescription!: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
