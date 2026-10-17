import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Village foundation: governorates (with controlled reference data) and villages.
 *
 * Reference data is seeded here, inside the migration, so it is versioned,
 * reproducible and applied exactly once (the same approach the identity
 * migration uses for roles). The seed is idempotent through ON CONFLICT.
 */
export class CreateGovernoratesAndVillages1760731200000
  implements MigrationInterface
{
  name = 'CreateGovernoratesAndVillages1760731200000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE governorates (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        name_ar text NOT NULL,
        name_en text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_governorates_name_ar UNIQUE (name_ar),
        CONSTRAINT chk_governorates_name_ar_not_blank CHECK (btrim(name_ar) <> ''),
        CONSTRAINT chk_governorates_name_en_not_blank CHECK (btrim(name_en) <> '')
      )
    `);

    await queryRunner.query(`
      CREATE TABLE villages (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        name_ar text NOT NULL,
        name_en text,
        governorate_id bigint NOT NULL,
        latitude numeric(9, 6),
        longitude numeric(9, 6),
        location_description text,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT fk_villages_governorate
          FOREIGN KEY (governorate_id) REFERENCES governorates(id) ON DELETE RESTRICT,
        CONSTRAINT chk_villages_name_ar_not_blank CHECK (btrim(name_ar) <> ''),
        CONSTRAINT chk_villages_name_en_not_blank
          CHECK (name_en IS NULL OR btrim(name_en) <> ''),
        CONSTRAINT chk_villages_location_description_not_blank
          CHECK (location_description IS NULL OR btrim(location_description) <> ''),
        CONSTRAINT chk_villages_latitude_range
          CHECK (latitude IS NULL OR latitude BETWEEN -90 AND 90),
        CONSTRAINT chk_villages_longitude_range
          CHECK (longitude IS NULL OR longitude BETWEEN -180 AND 180),
        CONSTRAINT chk_villages_coordinates_together
          CHECK ((latitude IS NULL) = (longitude IS NULL))
      )
    `);

    // FK column: speeds up "villages in a governorate" and FK checks.
    await queryRunner.query(
      'CREATE INDEX idx_villages_governorate_id ON villages (governorate_id)',
    );
    // Current-name lookups (the doc's initial index list: Arabic and English names).
    await queryRunner.query(
      'CREATE INDEX idx_villages_name_ar ON villages (name_ar)',
    );
    await queryRunner.query(
      'CREATE INDEX idx_villages_name_en ON villages (name_en) WHERE name_en IS NOT NULL',
    );

    // Official Palestinian governorates (16). Names follow the PCBS naming.
    await queryRunner.query(`
      INSERT INTO governorates (name_ar, name_en)
      VALUES
        ('جنين', 'Jenin'),
        ('طوباس والأغوار الشمالية', 'Tubas and Northern Valleys'),
        ('طولكرم', 'Tulkarm'),
        ('نابلس', 'Nablus'),
        ('قلقيلية', 'Qalqilya'),
        ('سلفيت', 'Salfit'),
        ('رام الله والبيرة', 'Ramallah and Al-Bireh'),
        ('أريحا والأغوار', 'Jericho and Al Aghwar'),
        ('القدس', 'Jerusalem'),
        ('بيت لحم', 'Bethlehem'),
        ('الخليل', 'Hebron'),
        ('شمال غزة', 'North Gaza'),
        ('غزة', 'Gaza'),
        ('دير البلح', 'Deir Al-Balah'),
        ('خان يونس', 'Khan Yunis'),
        ('رفح', 'Rafah')
      ON CONFLICT (name_ar) DO NOTHING
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Child table first because of the foreign key. Indexes drop with the table.
    await queryRunner.query('DROP TABLE villages');
    await queryRunner.query('DROP TABLE governorates');
  }
}
