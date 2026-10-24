import {
  Column,
  Entity,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
@Entity({ name: 'village_cultural_heritage' })
export class CulturalHeritage {
  @PrimaryGeneratedColumn({ type: 'bigint' }) id!: string;
  @Column({ name: 'village_id', type: 'bigint' }) villageId!: string;
  @Column({ name: 'title', type: 'text' }) title!: string;
  @Column({ name: 'heritage_type', type: 'text' }) heritageType!: string;
  @Column({ name: 'description', type: 'text' }) description!: string;
  @Column({ name: 'source_reference', type: 'text' }) sourceReference!: string;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
