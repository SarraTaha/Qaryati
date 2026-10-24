import type { MigrationInterface, QueryRunner } from 'typeorm';
export class CreateVillageHistoryHeritage1761300000000
  implements MigrationInterface
{
  name = 'CreateVillageHistoryHeritage1761300000000';
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE village_histories (
      id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      village_id bigint NOT NULL,
      overview text NOT NULL, source_reference text NOT NULL, CONSTRAINT uq_village_histories_village UNIQUE (village_id), CONSTRAINT chk_history_overview CHECK (length(btrim(overview)) > 0), CONSTRAINT chk_history_source CHECK (length(btrim(source_reference)) > 0),
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT fk_village_histories_village FOREIGN KEY (village_id) REFERENCES villages(id) ON DELETE RESTRICT
    )`);
    await queryRunner.query(
      'CREATE INDEX idx_village_histories_village ON village_histories (village_id)',
    );
    await queryRunner.query(`CREATE TABLE village_historical_events (
      id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      village_id bigint NOT NULL,
      title text NOT NULL, description text NOT NULL, event_date date, reference_year integer, date_description text, source_reference text NOT NULL, CONSTRAINT chk_event_title CHECK (length(btrim(title)) > 0), CONSTRAINT chk_event_description CHECK (length(btrim(description)) > 0), CONSTRAINT chk_event_source CHECK (length(btrim(source_reference)) > 0), CONSTRAINT chk_event_chronology CHECK (event_date IS NOT NULL OR reference_year IS NOT NULL OR nullif(btrim(date_description), '') IS NOT NULL), CONSTRAINT chk_event_year CHECK (reference_year BETWEEN -5000 AND 3000),
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT fk_village_historical_events_village FOREIGN KEY (village_id) REFERENCES villages(id) ON DELETE RESTRICT
    )`);
    await queryRunner.query(
      'CREATE INDEX idx_village_historical_events_village ON village_historical_events (village_id)',
    );
    await queryRunner.query(`CREATE TABLE village_landmarks (
      id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      village_id bigint NOT NULL,
      name_ar text NOT NULL, name_en text, landmark_type text NOT NULL, description text, latitude numeric(9,6), longitude numeric(9,6), source_reference text NOT NULL, CONSTRAINT chk_landmark_name CHECK (length(btrim(name_ar)) > 0), CONSTRAINT chk_landmark_source CHECK (length(btrim(source_reference)) > 0), CONSTRAINT chk_landmark_type CHECK (landmark_type IN ('ARCHAEOLOGICAL_SITE','HISTORIC_BUILDING','SPRING','RELIGIOUS_SITE','VIEWPOINT','OTHER')), CONSTRAINT chk_landmark_coordinates CHECK ((latitude IS NULL AND longitude IS NULL) OR (latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180)),
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT fk_village_landmarks_village FOREIGN KEY (village_id) REFERENCES villages(id) ON DELETE RESTRICT
    )`);
    await queryRunner.query(
      'CREATE INDEX idx_village_landmarks_village ON village_landmarks (village_id)',
    );
    await queryRunner.query(`CREATE TABLE village_cultural_heritage (
      id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      village_id bigint NOT NULL,
      title text NOT NULL, heritage_type text NOT NULL, description text NOT NULL, source_reference text NOT NULL, CONSTRAINT chk_heritage_title CHECK (length(btrim(title)) > 0), CONSTRAINT chk_heritage_description CHECK (length(btrim(description)) > 0), CONSTRAINT chk_heritage_source CHECK (length(btrim(source_reference)) > 0), CONSTRAINT chk_heritage_type CHECK (heritage_type IN ('TRADITION','TRADITIONAL_FOOD','FOLKLORE','FESTIVAL','ARCHITECTURAL_TRADITION','OTHER')),
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT fk_village_cultural_heritage_village FOREIGN KEY (village_id) REFERENCES villages(id) ON DELETE RESTRICT
    )`);
    await queryRunner.query(
      'CREATE INDEX idx_village_cultural_heritage_village ON village_cultural_heritage (village_id)',
    );
    await queryRunner.query(
      'CREATE INDEX idx_village_historical_events_chronology ON village_historical_events (village_id, reference_year, event_date, id)',
    );
  }
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE village_cultural_heritage');
    await queryRunner.query('DROP TABLE village_landmarks');
    await queryRunner.query('DROP TABLE village_historical_events');
    await queryRunner.query('DROP TABLE village_histories');
  }
}
