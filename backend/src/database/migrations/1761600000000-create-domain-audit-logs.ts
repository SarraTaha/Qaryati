import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateDomainAuditLogs1761600000000 implements MigrationInterface {
  name = 'CreateDomainAuditLogs1761600000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE domain_audit_logs (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        actor_user_id bigint NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        entity_type text NOT NULL,
        entity_id bigint NOT NULL,
        action text NOT NULL,
        changes jsonb NOT NULL DEFAULT '{}'::jsonb,
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT chk_domain_audit_logs_entity_type CHECK (
          entity_type IN ('VILLAGE', 'POPULATION_RECORD')
        ),
        CONSTRAINT chk_domain_audit_logs_action CHECK (
          action IN ('CREATE', 'UPDATE')
        ),
        CONSTRAINT chk_domain_audit_logs_entity_id CHECK (
          entity_id > 0
        )
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_domain_audit_logs_entity"
      ON domain_audit_logs (entity_type, entity_id)
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_domain_audit_logs_actor"
      ON domain_audit_logs (actor_user_id)
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE domain_audit_logs');
  }
}
