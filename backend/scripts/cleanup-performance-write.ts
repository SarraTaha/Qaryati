
import 'dotenv/config';
import { Client } from 'pg';

const EXPECTED_DATABASE = 'qaryati_performance_test';
const DATASET_MARKER = 'K6_PERF_DATASET:villages-perf-v1';

const runId = process.env.RUN_ID;
const apply = process.argv.includes('--apply');
const editorEmail =
  process.env.K6_SEED_EMAIL || 'k6-editor@example.test';

async function main(): Promise<void> {
  if (!runId || runId.length > 40 || /[^A-Za-z0-9_-]/.test(runId)) {
    throw new Error('A valid RUN_ID is required.');
  }

  if (process.env.DATABASE_NAME !== EXPECTED_DATABASE) {
    throw new Error(
      `Cleanup is allowed only on ${EXPECTED_DATABASE}.`,
    );
  }

  if (apply && process.env.CONFIRM_CLEANUP !== runId) {
    throw new Error(
      'CONFIRM_CLEANUP must exactly match RUN_ID.',
    );
  }

  const marker = `K6_PERF_WRITE:${runId}`;

  const client = new Client({
    host: process.env.DATABASE_HOST,
    port: Number(process.env.DATABASE_PORT || 5432),
    database: process.env.DATABASE_NAME,
    user: process.env.DATABASE_USER,
    password: process.env.DATABASE_PASSWORD,
  });

  await client.connect();

  try {
    const database = await client.query(
      'SELECT current_database() AS name',
    );

    if (database.rows[0].name !== EXPECTED_DATABASE) {
      throw new Error('Connected to an unexpected database.');
    }

    await client.query('BEGIN');

    await client.query(
      "SET LOCAL lock_timeout = '5s'",
    );

    await client.query(
      'LOCK TABLE villages IN SHARE ROW EXCLUSIVE MODE',
    );

    await client.query(
      'LOCK TABLE domain_audit_logs IN SHARE ROW EXCLUSIVE MODE',
    );

    const baselineCounts = async () => {
      const result = await client.query(
        `
        SELECT
          (
            SELECT COUNT(*)::int
            FROM villages
            WHERE location_description = $1
          ) AS villages,
          (
            SELECT COUNT(*)::int
            FROM village_alternative_names a
            JOIN villages v ON v.id = a.village_id
            WHERE v.location_description = $1
          ) AS alternative_names
        `,
        [DATASET_MARKER],
      );

      return result.rows[0];
    };

    const baselineBefore = await baselineCounts();

    const editor = await client.query(
      'SELECT id FROM users WHERE email = $1',
      [editorEmail],
    );

    if (editor.rowCount !== 1) {
      throw new Error('Expected exactly one test account.');
    }

    const actorId = editor.rows[0].id;

    const targets = await client.query(
      `
      SELECT id
      FROM villages
      WHERE location_description = $1
      ORDER BY id
      FOR UPDATE
      `,
      [marker],
    );

    const ids = targets.rows.map((row) => row.id);

    console.log('Mode:', apply ? 'APPLY' : 'DRY RUN');
    console.log('Database:', EXPECTED_DATABASE);
    console.log('RUN_ID:', runId);
    console.log('Marker:', marker);
    console.log('Target villages:', ids.length);
    console.log('Baseline before:', baselineBefore);

    if (ids.length === 0) {
      await client.query('ROLLBACK');
      console.log('No matching villages. Nothing deleted.');
      return;
    }

    const foreignKeys = await client.query(
      `
      SELECT
        ns.nspname AS schema_name,
        cls.relname AS table_name,
        att.attname AS column_name
      FROM pg_constraint c
      JOIN pg_class cls ON cls.oid = c.conrelid
      JOIN pg_namespace ns ON ns.oid = cls.relnamespace
      JOIN pg_attribute att
        ON att.attrelid = c.conrelid
        AND att.attnum = c.conkey[1]
      WHERE c.contype = 'f'
        AND c.confrelid = 'public.villages'::regclass
        AND cardinality(c.conkey) = 1
        AND cardinality(c.confkey) = 1
      `,
    );

    const quoteIdentifier = (value: string): string =>
      '"' + value.replace(/"/g, '""') + '"';

    for (const fk of foreignKeys.rows) {
      const table =
        `${quoteIdentifier(fk.schema_name)}.` +
        quoteIdentifier(fk.table_name);

      const column = quoteIdentifier(fk.column_name);

      const dependencies = await client.query(
        `
        SELECT COUNT(*)::int AS count
        FROM ${table}
        WHERE ${column} = ANY($1::bigint[])
        `,
        [ids],
      );

      if (dependencies.rows[0].count > 0) {
        throw new Error(
          `Unexpected dependent rows in ${table}.${column}. ` +
          'Cleanup aborted.',
        );
      }
    }

    const audit = await client.query(
      `
      SELECT
        COUNT(*)::int AS total,
        COUNT(*) FILTER (
          WHERE actor_user_id = $2
            AND action IN ('CREATE', 'UPDATE')
        )::int AS expected
      FROM domain_audit_logs
      WHERE entity_type = 'VILLAGE'
        AND entity_id = ANY($1::bigint[])
      `,
      [ids, actorId],
    );

    const auditCounts = audit.rows[0];

    if (auditCounts.total !== auditCounts.expected) {
      throw new Error(
        'Unexpected audit records found. Cleanup aborted.',
      );
    }

    console.log('Matching audit records:', auditCounts.expected);

    if (!apply) {
      await client.query('ROLLBACK');
      console.log('Dry run completed. Nothing deleted.');
      return;
    }

    const deletedAudit = await client.query(
      `
      DELETE FROM domain_audit_logs
      WHERE entity_type = 'VILLAGE'
        AND entity_id = ANY($1::bigint[])
        AND actor_user_id = $2
        AND action IN ('CREATE', 'UPDATE')
      `,
      [ids, actorId],
    );

    const deletedVillages = await client.query(
      `
      DELETE FROM villages
      WHERE location_description = $1
        AND id = ANY($2::bigint[])
      `,
      [marker, ids],
    );

    if (
      deletedVillages.rowCount !== ids.length ||
      deletedAudit.rowCount !== auditCounts.expected
    ) {
      throw new Error('Deleted row counts do not match preview.');
    }

    const remaining = await client.query(
      `
      SELECT COUNT(*)::int AS count
      FROM villages
      WHERE location_description = $1
      `,
      [marker],
    );

    if (remaining.rows[0].count !== 0) {
      throw new Error('Matching test villages remain.');
    }

    const baselineAfter = await baselineCounts();

    if (
      baselineBefore.villages !== baselineAfter.villages ||
      baselineBefore.alternative_names !==
        baselineAfter.alternative_names
    ) {
      throw new Error('Baseline dataset counts changed.');
    }

    await client.query('COMMIT');

    console.log('Deleted villages:', deletedVillages.rowCount);
    console.log('Deleted audit records:', deletedAudit.rowCount);
    console.log('Baseline after:', baselineAfter);
    console.log('Cleanup completed successfully.');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    await client.end();
  }
}

main().catch((error: unknown) => {
  console.error('Cleanup failed:', error);
  process.exitCode = 1;
});
