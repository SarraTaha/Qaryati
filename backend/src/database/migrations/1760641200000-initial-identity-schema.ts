import type { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialIdentitySchema1760641200000 implements MigrationInterface {
  name = 'InitialIdentitySchema1760641200000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE roles (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        name text NOT NULL,
        description text,
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_roles_name UNIQUE (name),
        CONSTRAINT chk_roles_name CHECK (name IN ('ADMIN', 'EDITOR', 'VIEWER'))
      )
    `);

    await queryRunner.query(`
      CREATE TABLE users (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        email text NOT NULL,
        full_name text NOT NULL,
        password_hash text NOT NULL,
        is_active boolean NOT NULL DEFAULT true,
        version integer NOT NULL DEFAULT 1,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        deleted_at timestamptz,
        CONSTRAINT chk_users_email_not_blank CHECK (btrim(email) <> ''),
        CONSTRAINT chk_users_full_name_not_blank CHECK (btrim(full_name) <> ''),
        CONSTRAINT chk_users_password_hash_not_blank CHECK (btrim(password_hash) <> '')
      )
    `);

    await queryRunner.query(
      'CREATE UNIQUE INDEX uq_users_email_ci ON users (lower(email))',
    );

    await queryRunner.query(`
      CREATE TABLE user_roles (
        user_id bigint NOT NULL,
        role_id bigint NOT NULL,
        assigned_at timestamptz NOT NULL DEFAULT now(),
        assigned_by bigint,
        CONSTRAINT pk_user_roles PRIMARY KEY (user_id, role_id),
        CONSTRAINT fk_user_roles_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        CONSTRAINT fk_user_roles_role FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE RESTRICT,
        CONSTRAINT fk_user_roles_assigned_by FOREIGN KEY (assigned_by) REFERENCES users(id) ON DELETE SET NULL
      )
    `);

    await queryRunner.query(
      'CREATE INDEX idx_user_roles_role_id ON user_roles (role_id)',
    );
    await queryRunner.query(
      'CREATE INDEX idx_user_roles_assigned_by ON user_roles (assigned_by) WHERE assigned_by IS NOT NULL',
    );

    await queryRunner.query(`
      INSERT INTO roles (name, description)
      VALUES
        ('ADMIN', 'Full system administration access'),
        ('EDITOR', 'Can create and manage village content'),
        ('VIEWER', 'Read-only access to published content')
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE user_roles');
    await queryRunner.query('DROP TABLE users');
    await queryRunner.query('DROP TABLE roles');
  }
}
