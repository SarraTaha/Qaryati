import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddVillageTrigramIndexes1761640000000
  implements MigrationInterface
{
  name = 'AddVillageTrigramIndexes1761640000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE EXTENSION IF NOT EXISTS pg_trgm
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_villages_name_ar_trgm
      ON villages USING GIN (name_ar gin_trgm_ops)
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_villages_name_en_trgm
      ON villages USING GIN (name_en gin_trgm_ops)
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_alternative_names_name_trgm
      ON village_alternative_names USING GIN (name gin_trgm_ops)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP INDEX IF EXISTS idx_alternative_names_name_trgm
    `);

    await queryRunner.query(`
      DROP INDEX IF EXISTS idx_villages_name_en_trgm
    `);

    await queryRunner.query(`
      DROP INDEX IF EXISTS idx_villages_name_ar_trgm
    `);
  }
}
