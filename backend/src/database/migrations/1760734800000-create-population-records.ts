
import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreatePopulationRecords1760734800000
  implements MigrationInterface
{
  name = 'CreatePopulationRecords1760734800000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE population_records (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        village_id bigint NOT NULL,
        reference_year integer NOT NULL,
        population integer NOT NULL,
        source_reference text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),

        CONSTRAINT fk_population_records_village
          FOREIGN KEY (village_id)
          REFERENCES villages(id)
          ON DELETE RESTRICT,

        CONSTRAINT chk_population_records_reference_year
          CHECK (reference_year BETWEEN 1800 AND 2100),

        CONSTRAINT chk_population_records_population_positive
          CHECK (population > 0),

        CONSTRAINT chk_population_records_source_reference_not_blank
          CHECK (btrim(source_reference) <> '')
      )
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX uq_population_records_village_year_source
      ON population_records
      (village_id, reference_year, source_reference)
    `);

    await queryRunner.query(`
      CREATE INDEX idx_population_records_village_year
      ON population_records (village_id, reference_year)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE population_records');
  }
}
