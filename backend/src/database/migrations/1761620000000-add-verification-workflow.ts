import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddVerificationWorkflow1761620000000
  implements MigrationInterface
{
  name = 'AddVerificationWorkflow1761620000000';

  private readonly tables = [
    'population_records',
    'village_historical_events',
    'village_histories',
    'village_cultural_heritage',
    'village_landmarks',
  ];

  async up(queryRunner: QueryRunner): Promise<void> {
    for (const table of this.tables) {
      await queryRunner.query(`
        ALTER TABLE "${table}"
        ADD COLUMN verification_status text NOT NULL DEFAULT 'DRAFT',
        ADD COLUMN reviewed_by_user_id bigint,
        ADD COLUMN reviewed_at timestamptz,
        ADD COLUMN rejection_reason text
      `);

      await queryRunner.query(`
        ALTER TABLE "${table}"
        ADD CONSTRAINT "FK_${table}_reviewer"
        FOREIGN KEY (reviewed_by_user_id)
        REFERENCES users(id)
        ON DELETE RESTRICT
      `);

      await queryRunner.query(`
        ALTER TABLE "${table}"
        ADD CONSTRAINT "CHK_${table}_verification"
        CHECK (
          (
            verification_status IN ('DRAFT', 'PENDING_REVIEW')
            AND reviewed_by_user_id IS NULL
            AND reviewed_at IS NULL
            AND rejection_reason IS NULL
          )
          OR
          (
            verification_status = 'VERIFIED'
            AND reviewed_by_user_id IS NOT NULL
            AND reviewed_at IS NOT NULL
            AND rejection_reason IS NULL
          )
          OR
          (
            verification_status = 'REJECTED'
            AND reviewed_by_user_id IS NOT NULL
            AND reviewed_at IS NOT NULL
            AND rejection_reason IS NOT NULL
            AND length(btrim(rejection_reason)) > 0
          )
        )
      `);

      await queryRunner.query(`
        CREATE INDEX "IDX_${table}_verification_status"
        ON "${table}" (verification_status)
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
        entity_type IN (
          'VILLAGE',
          'POPULATION_RECORD',
          'SOURCE',
          'HISTORICAL_EVENT',
          'VILLAGE_HISTORY',
          'HERITAGE',
          'LANDMARK'
        )
      )
    `);

    await queryRunner.query(`
      ALTER TABLE domain_audit_logs
      DROP CONSTRAINT chk_domain_audit_logs_action
    `);

    await queryRunner.query(`
      ALTER TABLE domain_audit_logs
      ADD CONSTRAINT chk_domain_audit_logs_action
      CHECK (
        action IN (
          'CREATE',
          'UPDATE',
          'DELETE',
          'SUBMIT',
          'VERIFY',
          'REJECT',
          'REVISE'
        )
      )
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    const auditRows: unknown = await queryRunner.query(`
      SELECT COUNT(*)::integer AS count
      FROM domain_audit_logs
      WHERE action IN ('SUBMIT', 'VERIFY', 'REJECT', 'REVISE')
         OR entity_type IN (
           'HISTORICAL_EVENT',
           'VILLAGE_HISTORY',
           'HERITAGE',
           'LANDMARK'
         )
    `);

    const auditCount = Number(
      (auditRows as Array<{ count: number }>)[0]?.count ?? 0,
    );

    if (auditCount > 0) {
      throw new Error(
        'Cannot revert verification migration while new audit records exist.',
      );
    }

    for (const table of this.tables) {
      const rows: unknown = await queryRunner.query(`
        SELECT COUNT(*)::integer AS count
        FROM "${table}"
        WHERE verification_status <> 'DRAFT'
           OR reviewed_by_user_id IS NOT NULL
           OR reviewed_at IS NOT NULL
           OR rejection_reason IS NOT NULL
      `);

      const count = Number((rows as Array<{ count: number }>)[0]?.count ?? 0);

      if (count > 0) {
        throw new Error(
          `Cannot revert verification migration: ${table} has verification data.`,
        );
      }
    }

    await queryRunner.query(`
      ALTER TABLE domain_audit_logs
      DROP CONSTRAINT chk_domain_audit_logs_action
    `);

    await queryRunner.query(`
      ALTER TABLE domain_audit_logs
      ADD CONSTRAINT chk_domain_audit_logs_action
      CHECK (action IN ('CREATE', 'UPDATE', 'DELETE'))
    `);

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

    for (const table of [...this.tables].reverse()) {
      await queryRunner.query(`
        DROP INDEX "IDX_${table}_verification_status"
      `);

      await queryRunner.query(`
        ALTER TABLE "${table}"
        DROP CONSTRAINT "CHK_${table}_verification"
      `);

      await queryRunner.query(`
        ALTER TABLE "${table}"
        DROP CONSTRAINT "FK_${table}_reviewer"
      `);

      await queryRunner.query(`
        ALTER TABLE "${table}"
        DROP COLUMN rejection_reason,
        DROP COLUMN reviewed_at,
        DROP COLUMN reviewed_by_user_id,
        DROP COLUMN verification_status
      `);
    }
  }
}
