import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateSourcesAndProvenance1761610000000
  implements MigrationInterface
{
  name = 'CreateSourcesAndProvenance1761610000000';

  private readonly linkedTables = [
    'population_records',
    'village_histories',
    'village_historical_events',
    'village_cultural_heritage',
    'village_landmarks',
  ];

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE sources (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        title text NOT NULL,
        source_type text NOT NULL,
        url text,
        reference text,
        author_publisher text,
        publication_year integer,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),

        CONSTRAINT chk_sources_title
          CHECK (length(btrim(title)) BETWEEN 1 AND 500),

        CONSTRAINT chk_sources_source_type
          CHECK (length(btrim(source_type)) BETWEEN 1 AND 100),

        CONSTRAINT chk_sources_url
          CHECK (url IS NULL OR length(btrim(url)) BETWEEN 1 AND 2000),

        CONSTRAINT chk_sources_reference
          CHECK (
            reference IS NULL
            OR length(btrim(reference)) BETWEEN 1 AND 2000
          ),

        CONSTRAINT chk_sources_location
          CHECK (url IS NOT NULL OR reference IS NOT NULL),

        CONSTRAINT chk_sources_author_publisher
          CHECK (
            author_publisher IS NULL
            OR length(btrim(author_publisher)) BETWEEN 1 AND 500
          ),

        CONSTRAINT chk_sources_publication_year
          CHECK (
            publication_year IS NULL
            OR publication_year BETWEEN 1 AND 2100
          )
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_sources_title" ON sources (title)
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_sources_source_type" ON sources (source_type)
    `);

    for (const table of this.linkedTables) {
      await queryRunner.query(`
        ALTER TABLE "${table}"
        ADD COLUMN source_id bigint
      `);

      await queryRunner.query(`
        ALTER TABLE "${table}"
        ADD CONSTRAINT "FK_${table}_source"
        FOREIGN KEY (source_id)
        REFERENCES sources(id)
        ON DELETE RESTRICT
      `);

      await queryRunner.query(`
        CREATE INDEX "IDX_${table}_source_id"
        ON "${table}" (source_id)
      `);
    }

    await queryRunner.query(`
      ALTER TABLE domain_audit_logs
      DROP CONSTRAINT chk_domain_audit_logs_entity_type
    `);

    await queryRunner.query(`
      ALTER TABLE domain_audit_logs
      ADD CONSTRAINT chk_domain_audit_logs_entity_type
      CHECK (
        entity_type IN ('VILLAGE', 'POPULATION_RECORD', 'SOURCE')
      )
    `);

    await queryRunner.query(`
      ALTER TABLE domain_audit_logs
      DROP CONSTRAINT chk_domain_audit_logs_action
    `);

    await queryRunner.query(`
      ALTER TABLE domain_audit_logs
      ADD CONSTRAINT chk_domain_audit_logs_action
      CHECK (action IN ('CREATE', 'UPDATE', 'DELETE'))
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    const rows: unknown = await queryRunner.query(`
      SELECT COUNT(*)::integer AS count
      FROM domain_audit_logs
      WHERE entity_type = 'SOURCE' OR action = 'DELETE'
    `);

    if (
      Array.isArray(rows) &&
      rows.length > 0 &&
      typeof rows[0] === 'object' &&
      rows[0] !== null &&
      'count' in rows[0] &&
      Number((rows[0] as { count: unknown }).count) > 0
    ) {
      throw new Error(
        'Cannot revert sources migration while SOURCE or DELETE audit records exist. Review and resolve these records before rollback.',
      );
    }
    await queryRunner.query(`
      ALTER TABLE domain_audit_logs
      DROP CONSTRAINT chk_domain_audit_logs_action
    `);

    await queryRunner.query(`
      ALTER TABLE domain_audit_logs
      ADD CONSTRAINT chk_domain_audit_logs_action
      CHECK (action IN ('CREATE', 'UPDATE'))
    `);

    await queryRunner.query(`
      ALTER TABLE domain_audit_logs
      DROP CONSTRAINT chk_domain_audit_logs_entity_type
    `);

    await queryRunner.query(`
      ALTER TABLE domain_audit_logs
      ADD CONSTRAINT chk_domain_audit_logs_entity_type
      CHECK (entity_type IN ('VILLAGE', 'POPULATION_RECORD'))
    `);

    for (const table of [...this.linkedTables].reverse()) {
      await queryRunner.query(`
        DROP INDEX "IDX_${table}_source_id"
      `);

      await queryRunner.query(`
        ALTER TABLE "${table}"
        DROP CONSTRAINT "FK_${table}_source"
      `);

      await queryRunner.query(`
        ALTER TABLE "${table}"
        DROP COLUMN source_id
      `);
    }

    await queryRunner.query('DROP TABLE sources');
  }
}
