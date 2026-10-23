
import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateAgriculturalProducts1761066000000
  implements MigrationInterface
{
  name = 'CreateAgriculturalProducts1761066000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE agricultural_products (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        village_id bigint NOT NULL,
        name_ar text NOT NULL,
        name_en text,
        description text,

        CONSTRAINT fk_agricultural_products_village
          FOREIGN KEY (village_id)
          REFERENCES villages(id)
          ON DELETE CASCADE,

        CONSTRAINT chk_agricultural_products_name_ar_not_blank
          CHECK (btrim(name_ar) <> '')
      )
    `);

    await queryRunner.query(`
      CREATE INDEX idx_agricultural_products_village
      ON agricultural_products (village_id)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE agricultural_products');
  }
}
