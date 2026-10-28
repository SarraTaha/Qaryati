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
interface IdResponse {
  id: string;
}
interface VerificationResponse {
  id: string;
  status: string;
  reviewedByUserId: string | null;
  reviewedAt: string | null;
  rejectionReason: string | null;
}

describe('Verification workflow (e2e, database-backed)', () => {
  let app: INestApplication;
  let db: DataSource;
  let villageId: string;
  let sourceId: string;
  let sourcedRecordId: string;
  let legacyRecordId: string;
  let adminId: string;

  const stamp = Date.now();
  const password = 'StrongPass123!';
  const emails = {
    editor: `verification.editor.${stamp}@example.com`,
    admin: `verification.admin.${stamp}@example.com`,
    viewer: `verification.viewer.${stamp}@example.com`,
  };
  const tokens = { editor: '', admin: '', viewer: '' };
  const http = (): Server => app.getHttpServer() as Server;
  const url = (id: string, action: string) =>
    `/api/v1/verification/population/${id}/${action}`;

  async function registerWithRole(
    role: 'EDITOR' | 'ADMIN' | 'VIEWER',
  ): Promise<{ id: string; token: string }> {
    const email = emails[role.toLowerCase() as keyof typeof emails];
    const registered = await request(http())
      .post('/api/v1/auth/register')
      .send({ email, fullName: `Verification ${role}`, password })
      .expect(201);
    const id = (registered.body as AuthResponse).user.id;

    if (role !== 'VIEWER') {
      await db.query(
        `INSERT INTO user_roles (user_id, role_id)
         SELECT $1::bigint, id FROM roles WHERE name = $2
         ON CONFLICT DO NOTHING`,
        [id, role],
      );
    }
    const loggedIn = await request(http())
      .post('/api/v1/auth/login')
      .send({ email, password })
      .expect(200);
    return { id, token: (loggedIn.body as AuthResponse).accessToken };
  }

  beforeAll(async () => {
    if (
      process.env.DATABASE_NAME !== 'qaryati_audit_test' &&
      !(
        process.env.GITHUB_ACTIONS === 'true' &&
        process.env.DATABASE_NAME === 'qaryati'
      )
    ) {
      throw new Error('Verification E2E requires the dedicated test database');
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

    const editor = await registerWithRole('EDITOR');
    void editor.id;
    tokens.editor = editor.token;
    const admin = await registerWithRole('ADMIN');
    adminId = admin.id;
    tokens.admin = admin.token;
    tokens.viewer = (await registerWithRole('VIEWER')).token;

    const governorates = await request(http())
      .get('/api/v1/governorates')
      .set('Authorization', `Bearer ${tokens.editor}`)
      .expect(200);
    const hebron = (governorates.body as { id: string; nameEn: string }[]).find(
      (item) => item.nameEn === 'Hebron',
    );
    if (!hebron) throw new Error('Hebron governorate is missing');

    const village = await request(http())
      .post('/api/v1/villages')
      .set('Authorization', `Bearer ${tokens.editor}`)
      .send({
        nameAr: `قرية التحقق التجريبية ${stamp}`,
        nameEn: `Verification E2E ${stamp}`,
        governorateId: hebron.id,
      })
      .expect(201);
    villageId = (village.body as IdResponse).id;

    const source = await request(http())
      .post('/api/v1/sources')
      .set('Authorization', `Bearer ${tokens.editor}`)
      .send({
        title: `Verification E2E Source ${stamp}`,
        sourceType: 'BOOK',
        reference: `Verification E2E reference ${stamp}`,
      })
      .expect(201);
    sourceId = (source.body as IdResponse).id;

    const sourcedRecord = await request(http())
      .post(`/api/v1/villages/${villageId}/population`)
      .set('Authorization', `Bearer ${tokens.editor}`)
      .send({
        referenceYear: 2020,
        population: 1200,
        sourceReference: 'Structured test reference',
        sourceId,
      })
      .expect(201);
    sourcedRecordId = (sourcedRecord.body as IdResponse).id;

    const legacyRecord = await request(http())
      .post(`/api/v1/villages/${villageId}/population`)
      .set('Authorization', `Bearer ${tokens.editor}`)
      .send({
        referenceYear: 2021,
        population: 1400,
        sourceReference: 'Unverified legacy reference only',
      })
      .expect(201);
    legacyRecordId = (legacyRecord.body as IdResponse).id;
  }, 60000);

  afterAll(async () => {
    try {
      if (db?.isInitialized) {
        if (sourcedRecordId && legacyRecordId) {
          await db.query(
            `DELETE FROM domain_audit_logs
             WHERE entity_type = 'POPULATION_RECORD'
               AND entity_id = ANY($1::bigint[])`,
            [[sourcedRecordId, legacyRecordId]],
          );
        }
        if (villageId) {
          await db.query(
            'DELETE FROM population_records WHERE village_id = $1',
            [villageId],
          );
          await db.query('DELETE FROM villages WHERE id = $1', [villageId]);
        }
        if (sourceId) {
          await db.query('DELETE FROM sources WHERE id = $1', [sourceId]);
        }
        await db.query(
          `DELETE FROM domain_audit_logs
           WHERE actor_user_id IN (
             SELECT id FROM users WHERE email = ANY($1::text[])
           )`,
          [Object.values(emails)],
        );
        await db.query('DELETE FROM users WHERE email = ANY($1::text[])', [
          Object.values(emails),
        ]);
      }
    } finally {
      if (app) await app.close();
    }
  });

  it('starts new records as DRAFT (including legacy text-only sources)', async () => {
    const response = await request(http())
      .get(`/api/v1/villages/${villageId}/population`)
      .set('Authorization', `Bearer ${tokens.viewer}`)
      .expect(200);
    const records = response.body as Array<{
      id: string;
      verificationStatus: string;
      sourceId: string | null;
    }>;
    expect(
      records.find((row) => row.id === sourcedRecordId)?.verificationStatus,
    ).toBe('DRAFT');
    expect(records.find((row) => row.id === legacyRecordId)).toMatchObject({
      verificationStatus: 'DRAFT',
      sourceId: null,
    });
  });

  it('rejects unauthenticated submit (401) and VIEWER submit (403)', async () => {
    await request(http()).post(url(sourcedRecordId, 'submit')).expect(401);
    await request(http())
      .post(url(sourcedRecordId, 'submit'))
      .set('Authorization', `Bearer ${tokens.viewer}`)
      .expect(403);
  });

  it('lets EDITOR submit but not verify (and prevents duplicate submit)', async () => {
    const submitted = await request(http())
      .post(url(sourcedRecordId, 'submit'))
      .set('Authorization', `Bearer ${tokens.editor}`)
      .expect(201);
    expect((submitted.body as VerificationResponse).status).toBe(
      'PENDING_REVIEW',
    );

    await request(http())
      .post(url(sourcedRecordId, 'verify'))
      .set('Authorization', `Bearer ${tokens.editor}`)
      .expect(403);
    await request(http())
      .post(url(sourcedRecordId, 'submit'))
      .set('Authorization', `Bearer ${tokens.editor}`)
      .expect(409);
  });

  it('lets ADMIN verify a sourced record and audits the transition', async () => {
    const verified = await request(http())
      .post(url(sourcedRecordId, 'verify'))
      .set('Authorization', `Bearer ${tokens.admin}`)
      .expect(201);
    const body = verified.body as VerificationResponse;
    expect(body.status).toBe('VERIFIED');
    expect(body.reviewedByUserId).toBe(adminId);
    expect(body.reviewedAt).toBeTruthy();

    const audit = await db.query<
      Array<{
        actor_user_id: string;
        changes: { previousStatus: string; newStatus: string };
      }>
    >(
      `SELECT actor_user_id::text, changes FROM domain_audit_logs
       WHERE entity_type = 'POPULATION_RECORD'
         AND entity_id = $1 AND action = 'VERIFY'`,
      [sourcedRecordId],
    );
    expect(audit).toHaveLength(1);
    expect(audit[0].actor_user_id).toBe(adminId);
    expect(audit[0].changes).toMatchObject({
      previousStatus: 'PENDING_REVIEW',
      newStatus: 'VERIFIED',
    });
  });

  it('filters verified and draft records by status', async () => {
    const verified = await request(http())
      .get(`/api/v1/villages/${villageId}/population?status=VERIFIED`)
      .set('Authorization', `Bearer ${tokens.viewer}`)
      .expect(200);
    expect((verified.body as IdResponse[]).map((row) => row.id)).toContain(
      sourcedRecordId,
    );
    expect((verified.body as IdResponse[]).map((row) => row.id)).not.toContain(
      legacyRecordId,
    );

    const draft = await request(http())
      .get(`/api/v1/villages/${villageId}/population?status=DRAFT`)
      .set('Authorization', `Bearer ${tokens.viewer}`)
      .expect(200);
    expect((draft.body as IdResponse[]).map((row) => row.id)).toContain(
      legacyRecordId,
    );
  });

  it('rejects unknown status values with 400', async () => {
    await request(http())
      .get(`/api/v1/villages/${villageId}/population?status=INVALID`)
      .set('Authorization', `Bearer ${tokens.viewer}`)
      .expect(400);
  });

  it('does not verify legacy text-only data without a structured source', async () => {
    await request(http())
      .post(url(legacyRecordId, 'submit'))
      .set('Authorization', `Bearer ${tokens.editor}`)
      .expect(201);
    await request(http())
      .post(url(legacyRecordId, 'verify'))
      .set('Authorization', `Bearer ${tokens.admin}`)
      .expect(400);

    const rows = await db.query<Array<{ verification_status: string }>>(
      'SELECT verification_status FROM population_records WHERE id = $1',
      [legacyRecordId],
    );
    expect(rows[0].verification_status).toBe('PENDING_REVIEW');
  });

  it('lets ADMIN reject and EDITOR revise with audit entries', async () => {
    const rejected = await request(http())
      .post(url(legacyRecordId, 'reject'))
      .set('Authorization', `Bearer ${tokens.admin}`)
      .send({ reason: 'A structured source is required' })
      .expect(201);
    expect((rejected.body as VerificationResponse).status).toBe('REJECTED');
    expect((rejected.body as VerificationResponse).rejectionReason).toBe(
      'A structured source is required',
    );

    const revised = await request(http())
      .post(url(legacyRecordId, 'revise'))
      .set('Authorization', `Bearer ${tokens.editor}`)
      .expect(201);
    expect((revised.body as VerificationResponse).status).toBe('DRAFT');

    const actions = await db.query<Array<{ action: string }>>(
      `SELECT action FROM domain_audit_logs
       WHERE entity_type = 'POPULATION_RECORD' AND entity_id = $1
         AND action IN ('SUBMIT', 'REJECT', 'REVISE')`,
      [legacyRecordId],
    );
    expect(actions.map((row) => row.action)).toEqual(
      expect.arrayContaining(['SUBMIT', 'REJECT', 'REVISE']),
    );
  });

  it('rejects malformed BIGINT record IDs', async () => {
    await request(http())
      .post(url('9223372036854775808', 'submit'))
      .set('Authorization', `Bearer ${tokens.editor}`)
      .expect(400);
  });




  
  it('rolls back the database update when audit recording fails', async () => {
    const auditService = app.get(DomainAuditService);

    // The legacy record was returned to DRAFT by the REVISE test.
    const before = await db.query<Array<{ verification_status: string }>>(
      'SELECT verification_status FROM population_records WHERE id = $1',
      [legacyRecordId],
    );

    expect(before[0]?.verification_status).toBe('DRAFT');

    const auditSpy = jest
      .spyOn(auditService, 'record')
      .mockRejectedValueOnce(new Error('Simulated audit failure'));

    try {
      await request(http())
        .post(url(legacyRecordId, 'submit'))
        .set('Authorization', `Bearer ${tokens.editor}`)
        .expect(500);

      const after = await db.query<Array<{ verification_status: string }>>(
        'SELECT verification_status FROM population_records WHERE id = $1',
        [legacyRecordId],
      );

      expect(after[0]?.verification_status).toBe('DRAFT');
      expect(auditSpy).toHaveBeenCalledTimes(1);
    } finally {
      auditSpy.mockRestore();
    }
  });

});
