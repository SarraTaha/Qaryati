import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateEconomyAndFacilities1761400000000
  implements MigrationInterface
{
  name = 'CreateEconomyAndFacilities1761400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE village_economic_activities (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        village_id bigint NOT NULL,
        name_ar text NOT NULL,
        name_en text,
        activity_type text NOT NULL,
        description text,
        source_reference text,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),

        CONSTRAINT fk_economic_activities_village
          FOREIGN KEY (village_id)
          REFERENCES villages(id)
          ON DELETE RESTRICT,

        CONSTRAINT chk_economic_activity_name
          CHECK (length(btrim(name_ar)) > 0),

        CONSTRAINT chk_economic_activity_type
          CHECK (
            activity_type IN (
              'LOCAL_INDUSTRY',
              'TRADITIONAL_CRAFT',
              'TRADE',
              'TOURISM',
              'SERVICES',
              'OTHER'
            )
          )
      )
    `);

    await queryRunner.query(`
      CREATE INDEX idx_economic_activities_village
      ON village_economic_activities (village_id)
    `);

    await queryRunner.query(`
      CREATE TABLE village_facilities (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        village_id bigint NOT NULL,
        name_ar text NOT NULL,
        name_en text,
        facility_type text NOT NULL,
        description text,
        latitude numeric(9,6),
        longitude numeric(9,6),
        source_reference text,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),

        CONSTRAINT fk_facilities_village
          FOREIGN KEY (village_id)
          REFERENCES villages(id)
          ON DELETE RESTRICT,

        CONSTRAINT chk_facility_name
          CHECK (length(btrim(name_ar)) > 0),

        CONSTRAINT chk_facility_type
          CHECK (
            facility_type IN (
              'SCHOOL',
              'CLINIC',
              'LIBRARY',
              'COMMUNITY_CENTER',
              'PARK',
              'SPORTS_FACILITY',
              'OTHER'
            )
          ),

        CONSTRAINT chk_facility_coordinates
          CHECK (
            (latitude IS NULL AND longitude IS NULL)
            OR
            (
              latitude BETWEEN -90 AND 90
              AND longitude BETWEEN -180 AND 180
            )
          )
      )
    `);

    await queryRunner.query(`
      CREATE INDEX idx_facilities_village
      ON village_facilities (village_id)
    `);

    await queryRunner.query(`
      CREATE INDEX idx_facilities_village_type
      ON village_facilities (village_id, facility_type)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE village_facilities');
    await queryRunner.query('DROP TABLE village_economic_activities');
  }
}
