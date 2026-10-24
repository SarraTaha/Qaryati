import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Village } from '../../villages/entities/village.entity';

export enum VillageRelationshipType {
  NEARBY = 'NEARBY',
  ADMINISTERED_BY = 'ADMINISTERED_BY',
}

@Entity({ name: 'village_geographic_relationships' })
export class VillageRelationship {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id!: string;

  @Column({ name: 'village_id', type: 'bigint' })
  villageId!: string;

  @ManyToOne(() => Village, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'village_id' })
  village?: Village;

  @Column({
    name: 'related_village_id',
    type: 'bigint',
    nullable: true,
  })
  relatedVillageId!: string | null;

  @ManyToOne(() => Village, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'related_village_id' })
  relatedVillage?: Village | null;

  @Column({
    name: 'related_place_name',
    type: 'text',
    nullable: true,
  })
  relatedPlaceName!: string | null;

  @Column({
    name: 'relationship_type',
    type: 'text',
  })
  relationshipType!: VillageRelationshipType;

  @CreateDateColumn({
    name: 'created_at',
    type: 'timestamptz',
  })
  createdAt!: Date;
}
