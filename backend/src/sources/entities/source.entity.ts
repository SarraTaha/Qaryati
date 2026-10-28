import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity({ name: 'sources' })
@Index('IDX_sources_title', ['title'])
@Index('IDX_sources_source_type', ['sourceType'])
export class Source {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id!: string;

  @Column({ type: 'text' })
  title!: string;

  @Column({ name: 'source_type', type: 'text' })
  sourceType!: string;

  @Column({ type: 'text', nullable: true })
  url!: string | null;

  @Column({ type: 'text', nullable: true })
  reference!: string | null;

  @Column({ name: 'author_publisher', type: 'text', nullable: true })
  authorPublisher!: string | null;

  @Column({ name: 'publication_year', type: 'integer', nullable: true })
  publicationYear!: number | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
