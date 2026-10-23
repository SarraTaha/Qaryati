import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddRefreshTokens1760644800000 implements MigrationInterface {
  name = 'AddRefreshTokens1760644800000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE refresh_tokens (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        user_id bigint NOT NULL,
        token_hash char(64) NOT NULL,
        expires_at timestamptz NOT NULL,
        revoked_at timestamptz,
        replaced_by_token_id bigint,
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_refresh_tokens_hash UNIQUE (token_hash),
        CONSTRAINT fk_refresh_tokens_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        CONSTRAINT fk_refresh_tokens_replacement FOREIGN KEY (replaced_by_token_id) REFERENCES refresh_tokens(id) ON DELETE SET NULL,
        CONSTRAINT chk_refresh_tokens_expiry CHECK (expires_at > created_at)
      )
    `);
    await queryRunner.query(
      'CREATE INDEX idx_refresh_tokens_user_id ON refresh_tokens (user_id)',
    );
    await queryRunner.query(`
      CREATE INDEX idx_refresh_tokens_active
      ON refresh_tokens (expires_at)
      WHERE revoked_at IS NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE refresh_tokens');
  }
}
