import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAuditLogs1760648400000 implements MigrationInterface {
  name = 'AddAuditLogs1760648400000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE audit_logs (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        actor_user_id bigint NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        target_user_id bigint NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        action text NOT NULL,
        details jsonb NOT NULL DEFAULT '{}'::jsonb,
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT chk_audit_logs_action CHECK (
          action IN ('USER_STATUS_CHANGED', 'USER_ROLE_ASSIGNED', 'USER_ROLE_REMOVED')
        )
      )
    `);
    await queryRunner.query(
      'CREATE INDEX idx_audit_logs_target_created ON audit_logs (target_user_id, created_at DESC)',
    );
    await queryRunner.query(
      'CREATE INDEX idx_audit_logs_actor_created ON audit_logs (actor_user_id, created_at DESC)',
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE audit_logs');
  }
}
