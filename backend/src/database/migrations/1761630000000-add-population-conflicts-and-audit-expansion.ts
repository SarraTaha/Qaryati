import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddPopulationConflictsAndAuditExpansion1761630000000
  implements MigrationInterface
{
  name = 'AddPopulationConflictsAndAuditExpansion1761630000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE population_conflicts (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        village_id bigint NOT NULL,
        reference_year integer NOT NULL,
        status text NOT NULL DEFAULT 'UNRESOLVED',
        accepted_claim_id bigint,
        resolution_note text,
        resolved_by_user_id bigint,
        resolved_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_population_conflicts_fact UNIQUE (village_id, reference_year),
        CONSTRAINT fk_population_conflicts_village FOREIGN KEY (village_id)
          REFERENCES villages(id) ON DELETE RESTRICT,
        CONSTRAINT fk_population_conflicts_accepted_claim FOREIGN KEY (accepted_claim_id)
          REFERENCES population_records(id) ON DELETE RESTRICT,
        CONSTRAINT fk_population_conflicts_resolver FOREIGN KEY (resolved_by_user_id)
          REFERENCES users(id) ON DELETE RESTRICT,
        CONSTRAINT chk_population_conflicts_year CHECK (reference_year BETWEEN 1800 AND 2100),
        CONSTRAINT chk_population_conflicts_resolution CHECK (
          (status = 'UNRESOLVED' AND accepted_claim_id IS NULL AND resolution_note IS NULL
            AND resolved_by_user_id IS NULL AND resolved_at IS NULL)
          OR
          (status = 'RESOLVED' AND accepted_claim_id IS NOT NULL
            AND resolution_note IS NOT NULL AND length(btrim(resolution_note)) > 0
            AND resolved_by_user_id IS NOT NULL AND resolved_at IS NOT NULL)
        )
      )
    `);
    await queryRunner.query(`
      CREATE INDEX idx_population_conflicts_status
      ON population_conflicts (status, created_at, id)
    `);
    await queryRunner.query(`
      CREATE TABLE population_conflict_claims (
        conflict_id bigint NOT NULL,
        population_record_id bigint NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (conflict_id, population_record_id),
        CONSTRAINT fk_population_conflict_claims_conflict FOREIGN KEY (conflict_id)
          REFERENCES population_conflicts(id) ON DELETE CASCADE,
        CONSTRAINT fk_population_conflict_claims_record FOREIGN KEY (population_record_id)
          REFERENCES population_records(id) ON DELETE RESTRICT
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX uq_population_conflict_claim_record
      ON population_conflict_claims (population_record_id)
    `);
    await queryRunner.query(`
      ALTER TABLE domain_audit_logs
      DROP CONSTRAINT chk_domain_audit_logs_entity_type
    `);
    await queryRunner.query(`
      ALTER TABLE domain_audit_logs
      ADD CONSTRAINT chk_domain_audit_logs_entity_type CHECK (
        entity_type IN (
          'VILLAGE', 'POPULATION_RECORD', 'SOURCE', 'HISTORICAL_EVENT',
          'VILLAGE_HISTORY', 'HERITAGE', 'LANDMARK', 'AGRICULTURAL_PRODUCT',
          'ECONOMIC_ACTIVITY', 'COMMUNITY_FACILITY', 'POPULATION_CONFLICT'
        )
      )
    `);
    await queryRunner.query(`
      ALTER TABLE domain_audit_logs
      DROP CONSTRAINT chk_domain_audit_logs_action
    `);
    await queryRunner.query(`
      ALTER TABLE domain_audit_logs
      ADD CONSTRAINT chk_domain_audit_logs_action CHECK (
        action IN (
          'CREATE', 'UPDATE', 'DELETE', 'SUBMIT', 'VERIFY', 'REJECT',
          'REVISE', 'DETECT', 'RESOLVE', 'REOPEN'
        )
      )
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    const rows: unknown = await queryRunner.query(`
      SELECT COUNT(*)::integer AS count FROM domain_audit_logs
      WHERE entity_type IN ('AGRICULTURAL_PRODUCT', 'ECONOMIC_ACTIVITY',
        'COMMUNITY_FACILITY', 'POPULATION_CONFLICT')
         OR action IN ('DETECT', 'RESOLVE', 'REOPEN')
    `);
    if (Number((rows as Array<{ count: number }>)[0]?.count ?? 0) > 0) {
      throw new Error(
        'Cannot revert conflict migration while expanded audit records exist.',
      );
    }
    await queryRunner.query(
      `ALTER TABLE domain_audit_logs DROP CONSTRAINT chk_domain_audit_logs_action`,
    );
    await queryRunner.query(`
      ALTER TABLE domain_audit_logs ADD CONSTRAINT chk_domain_audit_logs_action
      CHECK (action IN ('CREATE', 'UPDATE', 'DELETE', 'SUBMIT', 'VERIFY', 'REJECT', 'REVISE'))
    `);
    await queryRunner.query(
      `ALTER TABLE domain_audit_logs DROP CONSTRAINT chk_domain_audit_logs_entity_type`,
    );
    await queryRunner.query(`
      ALTER TABLE domain_audit_logs ADD CONSTRAINT chk_domain_audit_logs_entity_type
      CHECK (entity_type IN ('VILLAGE', 'POPULATION_RECORD', 'SOURCE',
        'HISTORICAL_EVENT', 'VILLAGE_HISTORY', 'HERITAGE', 'LANDMARK'))
    `);
    await queryRunner.query('DROP TABLE population_conflict_claims');
    await queryRunner.query('DROP TABLE population_conflicts');
  }
}
