import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddVillageIdentityAndAlternativeNames1761240000000
  implements MigrationInterface
{
  name = 'AddVillageIdentityAndAlternativeNames1761240000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE villages
      ADD COLUMN name_origin text
    `);

    await queryRunner.query(`
      CREATE TABLE village_alternative_names (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        village_id bigint NOT NULL,
        name text NOT NULL,
        language_code varchar(10),
        name_type text NOT NULL,
        source_reference text,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),

        CONSTRAINT fk_village_alternative_names_village
          FOREIGN KEY (village_id)
          REFERENCES villages(id)
          ON DELETE RESTRICT,

        CONSTRAINT chk_village_alternative_names_name
          CHECK (btrim(name) <> ''),

        CONSTRAINT chk_village_alternative_names_type
          CHECK (name_type IN (
            'ALTERNATIVE',
            'HISTORICAL',
            'TRANSLITERATION',
            'FORMER'
          )),

        CONSTRAINT chk_village_alternative_names_language
          CHECK (
            language_code IS NULL OR
            language_code ~ '^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$'
          ),

        CONSTRAINT chk_village_alternative_names_source
          CHECK (
            source_reference IS NULL OR
            btrim(source_reference) <> ''
          )
      )
    `);

    await queryRunner.query(`
      CREATE INDEX idx_village_alternative_names_village_id
      ON village_alternative_names (village_id)
    `);

    await queryRunner.query(`
      CREATE INDEX idx_village_alternative_names_name_lower
      ON village_alternative_names (lower(name))
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX uq_village_alternative_names_identity
      ON village_alternative_names (
        village_id,
        lower(btrim(name)),
        name_type,
        coalesce(language_code, '')
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE village_alternative_names
    `);

    await queryRunner.query(`
      ALTER TABLE villages
      DROP COLUMN name_origin
    `);
  }
}
