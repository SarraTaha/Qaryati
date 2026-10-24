
import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateVillageGeographicRelationships1761500000000
  implements MigrationInterface
{
  name = 'CreateVillageGeographicRelationships1761500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE village_geographic_relationships (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        village_id bigint NOT NULL,
        related_village_id bigint,
        related_place_name text,
        relationship_type text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),

        CONSTRAINT fk_vgr_village
          FOREIGN KEY (village_id)
          REFERENCES villages(id)
          ON DELETE RESTRICT,

        CONSTRAINT fk_vgr_related_village
          FOREIGN KEY (related_village_id)
          REFERENCES villages(id)
          ON DELETE RESTRICT,

        CONSTRAINT chk_vgr_relationship_type
          CHECK (relationship_type IN (
            'NEARBY',
            'ADMINISTERED_BY'
          )),

        CONSTRAINT chk_vgr_related_target
          CHECK (
            (
              related_village_id IS NOT NULL
              AND related_place_name IS NULL
            )
            OR
            (
              related_village_id IS NULL
              AND related_place_name IS NOT NULL
              AND btrim(related_place_name) <> ''
            )
          ),

        CONSTRAINT chk_vgr_no_self_reference
          CHECK (
            related_village_id IS NULL
            OR village_id <> related_village_id
          )
      )
    `);

    await queryRunner.query(`
      CREATE INDEX idx_vgr_village_id
      ON village_geographic_relationships (village_id)
    `);

    await queryRunner.query(`
      CREATE INDEX idx_vgr_related_village_id
      ON village_geographic_relationships (related_village_id)
      WHERE related_village_id IS NOT NULL
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX uq_vgr_related_village
      ON village_geographic_relationships (
        village_id,
        related_village_id,
        relationship_type
      )
      WHERE related_village_id IS NOT NULL
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX uq_vgr_related_place
      ON village_geographic_relationships (
        village_id,
        lower(btrim(related_place_name)),
        relationship_type
      )
      WHERE related_place_name IS NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE village_geographic_relationships
    `);
  }
}
