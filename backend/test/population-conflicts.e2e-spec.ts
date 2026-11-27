import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Server } from 'node:http';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { DomainAuditService } from '../src/audit/domain-audit.service';
import { AppModule } from '../src/app.module';
import { correlationIdMiddleware } from '../src/common/correlation-id.middleware';
import { HttpExceptionFilter } from '../src/common/http-exception.filter';

interface AuthResponse {
  accessToken: string;
  user: { id: string };
}

describe('Population conflicts (e2e, database-backed)', () => {
  let app: INestApplication;
  let db: DataSource;
  let audit: DomainAuditService;
  let villageId: string;
  let conflictId: string;
  const recordIds: string[] = [];
  const sourceIds: string[] = [];
  const userIds: string[] = [];
  const stamp = Date.now();
  const password = 'StrongPass123!';
  const tokens = { editor: '', admin: '', viewer: '' };
  const http = (): Server => app.getHttpServer() as Server;

  async function user(role: 'EDITOR' | 'ADMIN' | 'VIEWER') {
    const email = `conflict.${role.toLowerCase()}.${stamp}@example.com`;
    const registration = await request(http())
      .post('/api/v1/auth/register')
      .send({ email, fullName: `Conflict ${role}`, password })
      .expect(201);
    const id = (registration.body as AuthResponse).user.id;
    userIds.push(id);
    if (role !== 'VIEWER') {
      await db.query(
        `INSERT INTO user_roles (user_id, role_id)
         SELECT $1::bigint, id FROM roles WHERE name = $2
         ON CONFLICT DO NOTHING`,
        [id, role],
      );
    }
    const login = await request(http())
      .post('/api/v1/auth/login')
      .send({ email, password })
      .expect(200);
    return (login.body as AuthResponse).accessToken;
  }

  beforeAll(async () => {
    if (
      process.env.DATABASE_NAME !== 'qaryati_audit_test' &&
      !(
        process.env.GITHUB_ACTIONS === 'true' &&
        process.env.DATABASE_NAME === 'qaryati'
      )
    ) {
      throw new Error(
        'Population conflict E2E requires the dedicated test database',
      );
    }
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.use(correlationIdMiddleware);
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();
    db = app.get(DataSource);
    audit = app.get(DomainAuditService);
    tokens.editor = await user('EDITOR');
    tokens.admin = await user('ADMIN');
    tokens.viewer = await user('VIEWER');

    const governorates = await request(http())
      .get('/api/v1/governorates')
      .set('Authorization', `Bearer ${tokens.editor}`)
      .expect(200);
    const governorateId = (governorates.body as Array<{ id: string }>)[0].id;
    const village = await request(http())
      .post('/api/v1/villages')
      .set('Authorization', `Bearer ${tokens.editor}`)
      .send({ nameAr: `قرية تعارض ${stamp}`, governorateId })
      .expect(201);
    villageId = (village.body as { id: string }).id;

    for (const suffix of ['A', 'B']) {
      const response = await request(http())
        .post('/api/v1/sources')
        .set('Authorization', `Bearer ${tokens.editor}`)
        .send({
          title: `Conflict source ${suffix} ${stamp}`,
          sourceType: 'REPORT',
          reference: `Report ${suffix}`,
        })
        .expect(201);
      sourceIds.push((response.body as { id: string }).id);
    }
  }, 60000);

  afterAll(async () => {
    if (db?.isInitialized) {
      await db.query(
        'DELETE FROM domain_audit_logs WHERE actor_user_id = ANY($1::bigint[])',
        [userIds],
      );
      if (villageId) {
        await db.query(
          'DELETE FROM population_conflict_claims WHERE population_record_id = ANY($1::bigint[])',
          [recordIds],
        );
        await db.query(
          'DELETE FROM population_conflicts WHERE village_id = $1',
          [villageId],
        );
        await db.query('DELETE FROM population_records WHERE village_id = $1', [
          villageId,
        ]);
        await db.query('DELETE FROM villages WHERE id = $1', [villageId]);
      }
      if (sourceIds.length)
        await db.query('DELETE FROM sources WHERE id = ANY($1::bigint[])', [
          sourceIds,
        ]);
      await db.query('DELETE FROM users WHERE id = ANY($1::bigint[])', [
        userIds,
      ]);
    }
    if (app) await app.close();
  }, 60000);

  it('detects, authorizes, rolls back and serializes conflict resolution', async () => {
    const first = await request(http())
      .post(`/api/v1/villages/${villageId}/population`)
      .set('Authorization', `Bearer ${tokens.editor}`)
      .send({
        referenceYear: 2020,
        population: 1000,
        sourceReference: 'Source A claim',
        sourceId: sourceIds[0],
      })
      .expect(201);
    recordIds.push((first.body as { id: string }).id);

    const second = await request(http())
      .post(`/api/v1/villages/${villageId}/population`)
      .set('Authorization', `Bearer ${tokens.editor}`)
      .send({
        referenceYear: 2020,
        population: 1200,
        sourceReference: 'Source B claim',
        sourceId: sourceIds[1],
      })
      .expect(201);
    recordIds.push((second.body as { id: string }).id);

    await request(http())
      .post(`/api/v1/villages/${villageId}/population`)
      .set('Authorization', `Bearer ${tokens.editor}`)
      .send({
        referenceYear: 2020,
        population: 1000,
        sourceReference: 'Source A claim',
        sourceId: sourceIds[0],
      })
      .expect(409);

    const list = await request(http())
      .get('/api/v1/population-conflicts')
      .set('Authorization', `Bearer ${tokens.viewer}`)
      .expect(200);
    const conflict = (
      list.body as Array<{ id: string; claims: unknown[] }>
    ).find((item) => item.claims.length === 2);
    expect(conflict).toBeDefined();
    conflictId = conflict!.id;

    await request(http())
      .post(`/api/v1/population-conflicts/${conflictId}/resolve`)
      .set('Authorization', `Bearer ${tokens.viewer}`)
      .send({ acceptedClaimId: recordIds[0], resolutionNote: 'Not authorized' })
      .expect(403);

    jest
      .spyOn(audit, 'record')
      .mockRejectedValueOnce(new Error('forced audit failure'));
    await request(http())
      .post(`/api/v1/population-conflicts/${conflictId}/resolve`)
      .set('Authorization', `Bearer ${tokens.admin}`)
      .send({ acceptedClaimId: recordIds[0], resolutionNote: 'Rollback test' })
      .expect(500);
    const afterRollback = await db.query<{ status: string }[]>(
      'SELECT status FROM population_conflicts WHERE id = $1',
      [conflictId],
    );
    expect(afterRollback[0].status).toBe('UNRESOLVED');

    const attempts = await Promise.all([
      request(http())
        .post(`/api/v1/population-conflicts/${conflictId}/resolve`)
        .set('Authorization', `Bearer ${tokens.admin}`)
        .send({
          acceptedClaimId: recordIds[0],
          resolutionNote: 'Census methodology wins',
        }),
      request(http())
        .post(`/api/v1/population-conflicts/${conflictId}/resolve`)
        .set('Authorization', `Bearer ${tokens.admin}`)
        .send({
          acceptedClaimId: recordIds[1],
          resolutionNote: 'Competing decision',
        }),
    ]);
    expect(attempts.map((response) => response.status).sort()).toEqual([
      200, 409,
    ]);

    const rows = await db.query<
      Array<{ id: string; verification_status: string; source_id: string }>
    >(
      `SELECT id, verification_status, source_id FROM population_records
       WHERE id = ANY($1::bigint[]) ORDER BY id`,
      [recordIds],
    );
    expect(rows).toHaveLength(2);
    expect(rows.map((row) => row.source_id)).toEqual(
      expect.arrayContaining(sourceIds),
    );
    expect(
      rows.filter((row) => row.verification_status === 'VERIFIED'),
    ).toHaveLength(1);
    expect(
      rows.filter((row) => row.verification_status === 'REJECTED'),
    ).toHaveLength(1);

    const auditRows = await db.query<Array<{ action: string }>>(
      `SELECT action FROM domain_audit_logs
       WHERE entity_type = 'POPULATION_CONFLICT' AND entity_id = $1`,
      [conflictId],
    );
    expect(auditRows.map((row) => row.action)).toEqual(
      expect.arrayContaining(['DETECT', 'RESOLVE']),
    );
  }, 60000);
});
