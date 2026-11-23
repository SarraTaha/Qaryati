
import 'dotenv/config';
import * as argon2 from 'argon2';
import { Client } from 'pg';

const DATASET_VERSION = 'villages-perf-v1';
const DATASET_MARKER = `K6_PERF_DATASET:${DATASET_VERSION}`;
const WRITE_MARKER = 'K6_PERF_WRITE:';

const villageCount = Number(process.env.PERF_VILLAGE_COUNT ?? 5000);
const resetOnly = process.argv.includes('--reset-only');

const email = process.env.K6_SEED_EMAIL ?? 'k6-editor@example.test';
const password = process.env.K6_SEED_PASSWORD;

if (!password && !resetOnly) {
  throw new Error(
    'K6_SEED_PASSWORD is required when creating the isolated performance user.',
  );
}

if (
  !Number.isInteger(villageCount) ||
  villageCount < 1 ||
  villageCount > 100000
) {
  throw new Error(
    'PERF_VILLAGE_COUNT must be an integer between 1 and 100000.',
  );
}

// Safety: never run this seed against a normal application database.
if (process.env.DATABASE_NAME !== 'qaryati_performance_test') {
  throw new Error(
    'Performance seed can only run against qaryati_performance_test.',
  );
}

const client = new Client({
  host: process.env.DATABASE_HOST ?? 'localhost',
  port: Number(process.env.DATABASE_PORT ?? 5432),
  database: process.env.DATABASE_NAME,
  user: process.env.DATABASE_USER ?? 'qaryati',
  password: process.env.DATABASE_PASSWORD ?? 'change-me',
});

async function resetDataset(): Promise<void> {
  // Delete alternative names owned by performance villages first.
  // This avoids foreign-key RESTRICT violations.
  await client.query(
    `DELETE FROM village_alternative_names
     WHERE village_id IN (
       SELECT id
       FROM villages
       WHERE location_description = $1
          OR location_description LIKE $2
     )`,
    [DATASET_MARKER, `${WRITE_MARKER}%`],
  );

  // Delete only performance dataset villages and k6 write-test villages.
  await client.query(
    `DELETE FROM villages
     WHERE location_description = $1
        OR location_description LIKE $2`,
    [DATASET_MARKER, `${WRITE_MARKER}%`],
  );
}

async function seed(): Promise<void> {
  // Create or update the isolated k6 test account.
  const passwordHash = await argon2.hash(password!, {
    type: argon2.argon2id,
  });

  const userResult = await client.query<{ id: string }>(
    `INSERT INTO users (email, full_name, password_hash)
     VALUES ($1, 'K6 Performance Editor', $2)
     ON CONFLICT (lower(email)) DO UPDATE
       SET password_hash = EXCLUDED.password_hash,
           is_active = true,
           deleted_at = NULL,
           version = users.version + 1,
           updated_at = now()
     RETURNING id`,
    [email.toLowerCase(), passwordHash],
  );

  await client.query(
    `INSERT INTO user_roles (user_id, role_id)
     SELECT $1, id
     FROM roles
     WHERE name = 'EDITOR'
     ON CONFLICT (user_id, role_id) DO NOTHING`,
    [userResult.rows[0].id],
  );

  // Create the baseline performance dataset.
  await client.query(
    `INSERT INTO villages (
       name_ar,
       name_en,
       governorate_id,
       latitude,
       longitude,
       location_description
     )
     SELECT
       'قرية أداء ' || n,
       'Performance Village ' || n,
       ((n - 1) % 16 + 1)::bigint,
       (31 + ((n % 1000)::numeric / 10000))::numeric(9, 6),
       (34 + ((n % 1000)::numeric / 10000))::numeric(9, 6),
       $2
     FROM generate_series(1, $1::integer) AS n`,
    [villageCount, DATASET_MARKER],
  );

  // Add one alternative name for each generated performance village.
  await client.query(
    `INSERT INTO village_alternative_names (
       village_id,
       name,
       language_code,
       name_type,
       source_reference
     )
     SELECT
       v.id,
       'الاسم البديل لقرية الأداء ' ||
         ROW_NUMBER() OVER (ORDER BY v.id),
       'ar',
       'ALTERNATIVE',
       $2
     FROM villages v
     WHERE v.location_description = $1`,
    [DATASET_MARKER, DATASET_MARKER],
  );
}

async function main(): Promise<void> {
  await client.connect();

  try {
    // Defense in depth: verify the actual connected database.
    const databaseResult = await client.query<{
      database_name: string;
    }>('SELECT current_database() AS database_name');

    if (
      databaseResult.rows[0]?.database_name !==
      'qaryati_performance_test'
    ) {
      throw new Error('Wrong database. Performance seed cancelled.');
    }

    await client.query('BEGIN');

    await resetDataset();

    if (!resetOnly) {
      await seed();
    }

    await client.query('COMMIT');

    console.log(
      resetOnly
        ? `Reset ${DATASET_VERSION} and k6 write rows.`
        : `Seeded ${villageCount} villages and ${villageCount} alternative names for ${DATASET_VERSION}; editor ${email}.`,
    );
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    await client.end();
  }
}

void main();
