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

const client = new Client({
  host: process.env.DATABASE_HOST ?? 'localhost',
  port: Number(process.env.DATABASE_PORT ?? 5432),
  database: process.env.DATABASE_NAME ?? 'qaryati',
  user: process.env.DATABASE_USER ?? 'qaryati',
  password: process.env.DATABASE_PASSWORD ?? 'change-me',
});

async function resetDataset(): Promise<void> {
  await client.query(
    `DELETE FROM villages
     WHERE location_description = $1
        OR location_description LIKE $2`,
    [DATASET_MARKER, `${WRITE_MARKER}%`],
  );
}

async function seed(): Promise<void> {
  const passwordHash = await argon2.hash(password!, { type: argon2.argon2id });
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
     SELECT $1, id FROM roles WHERE name = 'EDITOR'
     ON CONFLICT (user_id, role_id) DO NOTHING`,
    [userResult.rows[0].id],
  );

  await client.query(
    `INSERT INTO villages (
       name_ar, name_en, governorate_id, latitude, longitude, location_description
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
}

async function main(): Promise<void> {
  await client.connect();
  try {
    await client.query('BEGIN');
    await resetDataset();
    if (!resetOnly) await seed();
    await client.query('COMMIT');
    console.log(
      resetOnly
        ? `Reset ${DATASET_VERSION} and k6 write rows.`
        : `Seeded ${villageCount} villages for ${DATASET_VERSION} and editor ${email}.`,
    );
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    await client.end();
  }
}

void main();
