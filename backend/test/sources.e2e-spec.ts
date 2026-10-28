import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Server } from 'node:http';
import request from 'supertest';
import { DataSource } from 'typeorm';

import { AppModule } from '../src/app.module';
import { correlationIdMiddleware } from '../src/common/correlation-id.middleware';
import { HttpExceptionFilter } from '../src/common/http-exception.filter';
import {
  DomainAuditAction,
  DomainAuditEntityType,
  DomainAuditLog,
} from '../src/audit/entities/domain-audit-log.entity';
interface AuthBody {
  accessToken: string;
  user: { id: string };
}

interface SourceBody {
  id: string;
  title: string;
  sourceType: string;
  url: string | null;
  reference: string | null;
  authorPublisher: string | null;
  publicationYear: number | null;
  createdAt: string;
  updatedAt: string;
}

describe('Sources (e2e, requires database)', () => {
  let app: INestApplication;
  let dataSource: DataSource;

  let actorUserId: string;
  let editorToken: string;
  let viewerToken: string;
  let adminToken: string;
  const createdSourceIds: string[] = [];

  const stamp = Date.now();
  const email = `sources.e2e.${stamp}@example.com`;
  const password = 'StrongPass123!';

  const http = (): Server => app.getHttpServer() as Server;

  beforeAll(async () => {
    const isDedicatedTestDb =
      process.env.DATABASE_NAME === 'qaryati_audit_test';

    const isGitHubActionsTestDb =
      process.env.GITHUB_ACTIONS === 'true' &&
      process.env.DATABASE_NAME === 'qaryati';

    if (!isDedicatedTestDb && !isGitHubActionsTestDb) {
      throw new Error(
        'Sources E2E requires qaryati_audit_test locally or the GitHub Actions test database',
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
    dataSource = app.get(DataSource);

    const registration = await request(http())
      .post('/api/v1/auth/register')
      .send({
        email,
        fullName: 'Sources E2E Test',
        password,
      })
      .expect(201);

    actorUserId = (registration.body as AuthBody).user.id;

    await dataSource.query(
      `INSERT INTO user_roles (user_id, role_id)
       SELECT u.id, r.id
       FROM users u
       CROSS JOIN roles r
       WHERE u.email = $1 AND r.name = 'EDITOR'`,
      [email],
    );

    const login = await request(http())
      .post('/api/v1/auth/login')
      .send({ email, password })
      .expect(200);

    editorToken = (login.body as AuthBody).accessToken;

    for (const role of ['VIEWER', 'ADMIN'] as const) {
      const roleEmail = `sources.${role.toLowerCase()}.${stamp}@example.com`;

      const roleRegistration = await request(http())
        .post('/api/v1/auth/register')
        .send({
          email: roleEmail,
          fullName: `Sources ${role} Test`,
          password,
        })
        .expect(201);

      await dataSource.query(
        `INSERT INTO user_roles (user_id, role_id)
         SELECT $1, id FROM roles WHERE name = $2
         ON CONFLICT DO NOTHING`,
        [(roleRegistration.body as AuthBody).user.id, role],
      );

      const roleLogin = await request(http())
        .post('/api/v1/auth/login')
        .send({ email: roleEmail, password })
        .expect(200);

      if (role === 'VIEWER') {
        viewerToken = (roleLogin.body as AuthBody).accessToken;
      } else {
        adminToken = (roleLogin.body as AuthBody).accessToken;
      }
    }
  }, 60000);
  afterAll(async () => {
    if (!dataSource) {
      if (app) await app.close();
      return;
    }

    if (createdSourceIds.length > 0) {
      await dataSource.query(
        `DELETE FROM sources WHERE id = ANY($1::bigint[])`,
        [createdSourceIds],
      );
    }

    const testEmails = [
      email,
      `sources.viewer.${stamp}@example.com`,
      `sources.admin.${stamp}@example.com`,
    ];

    await dataSource.query(
      `DELETE FROM domain_audit_logs
       WHERE actor_user_id IN (
         SELECT id FROM users WHERE email = ANY($1::text[])
       )`,
      [testEmails],
    );

    await dataSource.query(`DELETE FROM users WHERE email = ANY($1::text[])`, [
      testEmails,
    ]);

    await app.close();
  }, 30000);
  it('allows EDITOR to create a source', async () => {
    const response = await request(http())
      .post('/api/v1/sources')
      .set('Authorization', `Bearer ${editorToken}`)
      .send({
        title: `Sources E2E Reference ${stamp}`,
        sourceType: 'BOOK',
        reference: 'E2E test reference',
        authorPublisher: 'E2E Test Publisher',
        publicationYear: 2024,
      })
      .expect(201);

    const source = response.body as SourceBody;

    expect(source.id).toEqual(expect.any(String));
    expect(source.title).toBe(`Sources E2E Reference ${stamp}`);
    expect(source.sourceType).toBe('BOOK');
    expect(source.reference).toBe('E2E test reference');

    createdSourceIds.push(source.id);
  });

  it('allows VIEWER to read a source', async () => {
    const sourceId = createdSourceIds[0];

    const response = await request(http())
      .get(`/api/v1/sources/${sourceId}`)
      .set('Authorization', `Bearer ${viewerToken}`)
      .expect(200);

    const source = response.body as SourceBody;

    expect(source.id).toBe(sourceId);
    expect(source.title).toBe(`Sources E2E Reference ${stamp}`);
    expect(source.reference).toBe('E2E test reference');
  });

  it('forbids VIEWER from creating a source', async () => {
    await request(http())
      .post('/api/v1/sources')
      .set('Authorization', `Bearer ${viewerToken}`)
      .send({
        title: `Forbidden Source ${stamp}`,
        sourceType: 'BOOK',
        reference: 'Should not be created',
      })
      .expect(403);
  });

  it('allows EDITOR to update a source', async () => {
    const sourceId = createdSourceIds[0];

    const response = await request(http())
      .patch(`/api/v1/sources/${sourceId}`)
      .set('Authorization', `Bearer ${editorToken}`)
      .send({
        title: `Updated Sources E2E Reference ${stamp}`,
      })
      .expect(200);

    const source = response.body as SourceBody;

    expect(source.id).toBe(sourceId);
    expect(source.title).toBe(`Updated Sources E2E Reference ${stamp}`);
    expect(source.reference).toBe('E2E test reference');
  });

  it('forbids EDITOR from deleting a source', async () => {
    const sourceId = createdSourceIds[0];

    await request(http())
      .delete(`/api/v1/sources/${sourceId}`)
      .set('Authorization', `Bearer ${editorToken}`)
      .expect(403);
  });

  it('allows VIEWER to list sources', async () => {
    const response = await request(http())
      .get('/api/v1/sources')
      .set('Authorization', `Bearer ${viewerToken}`)
      .expect(200);

    const result = response.body as {
      items: SourceBody[];
      page: number;
      limit: number;
      total: number;
      totalPages: number;
    };

    expect(Array.isArray(result.items)).toBe(true);
    expect(result.page).toBe(1);
    expect(result.limit).toBe(10);
    expect(result.total).toBeGreaterThanOrEqual(1);
    expect(result.totalPages).toBeGreaterThanOrEqual(1);
    expect(result.items.some((source) => source.id === createdSourceIds[0]))
      .toBe(true);
  });
  it('rejects a source without URL or reference', async () => {
    await request(http())
      .post('/api/v1/sources')
      .set('Authorization', `Bearer ${editorToken}`)
      .send({
        title: `Invalid Sources E2E ${stamp}`,
        sourceType: 'BOOK',
      })
      .expect(400);
  });
  it('rejects an invalid source ID', async () => {
    await request(http())
      .get('/api/v1/sources/abc')
      .set('Authorization', `Bearer ${viewerToken}`)
      .expect(400);
  });
  it('rejects a source ID exceeding BIGINT range', async () => {
    await request(http())
      .get('/api/v1/sources/9223372036854775808')
      .set('Authorization', `Bearer ${viewerToken}`)
      .expect(400);
  });
  it('prevents deleting a source linked to a population record', async () => {
    const governoratesResponse = await request(http())
      .get('/api/v1/governorates')
      .set('Authorization', `Bearer ${editorToken}`)
      .expect(200);

    const governorate = (
      governoratesResponse.body as { id: string; nameEn: string }[]
    ).find((item) => item.nameEn === 'Hebron');

    if (!governorate) {
      throw new Error('Hebron governorate was not found');
    }

    const villageResponse = await request(http())
      .post('/api/v1/villages')
      .set('Authorization', `Bearer ${editorToken}`)
      .send({
        nameAr: `Ã™â€šÃ˜Â±Ã™Å Ã˜Â© Ã˜Â§Ã˜Â®Ã˜ÂªÃ˜Â¨Ã˜Â§Ã˜Â± Ã˜Â­Ã™â€¦Ã˜Â§Ã™Å Ã˜Â© Ã˜Â§Ã™â€žÃ™â€¦Ã˜ÂµÃ˜Â¯Ã˜Â± ${stamp}`,
        nameEn: `Source Restrict ${stamp}`,
        governorateId: governorate.id,
      })
      .expect(201);

    const villageId = (villageResponse.body as { id: string }).id;
    let linkedSourceId: string | undefined;

    try {
      const sourceResponse = await request(http())
        .post('/api/v1/sources')
        .set('Authorization', `Bearer ${editorToken}`)
        .send({
          title: `Linked Source ${stamp}`,
          sourceType: 'BOOK',
          reference: `Linked source reference ${stamp}`,
        })
        .expect(201);

      linkedSourceId = (sourceResponse.body as SourceBody).id;
      createdSourceIds.push(linkedSourceId);

      const populationResponse = await request(http())
        .post(`/api/v1/villages/${villageId}/population`)
        .set('Authorization', `Bearer ${editorToken}`)
        .send({
          referenceYear: 2020,
          population: 1500,
          sourceReference: `Population source ${stamp}`,
          sourceId: linkedSourceId,
        })
        .expect(201);

      const population = populationResponse.body as {
        id: string;
        villageId: string;
        sourceId: string | null;
      };

      expect(population.sourceId).toBe(linkedSourceId);

      await request(http())
        .delete(`/api/v1/sources/${linkedSourceId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(409);

      await request(http())
        .get(`/api/v1/sources/${linkedSourceId}`)
        .set('Authorization', `Bearer ${viewerToken}`)
        .expect(200);

      const populationRecords = await request(http())
        .get(`/api/v1/villages/${villageId}/population`)
        .set('Authorization', `Bearer ${viewerToken}`)
        .expect(200);

      expect(
        (
          populationRecords.body as { id: string; sourceId: string | null }[]
        ).some(
          (record) =>
            record.id === population.id && record.sourceId === linkedSourceId,
        ),
      ).toBe(true);

      const deleteLogs = await dataSource.query(
        `SELECT id FROM domain_audit_logs
         WHERE entity_type = 'SOURCE'
           AND entity_id = $1::bigint
           AND action = 'DELETE'`,
        [linkedSourceId],
      );

      expect(deleteLogs).toHaveLength(0);
    } finally {
      if (linkedSourceId) {
        await dataSource.query(
          'DELETE FROM population_records WHERE village_id = $1',
          [villageId],
        );
        await dataSource.query(
          `DELETE FROM domain_audit_logs
           WHERE entity_type = 'SOURCE' AND entity_id = $1::bigint`,
          [linkedSourceId],
        );
        await dataSource.query('DELETE FROM sources WHERE id = $1', [
          linkedSourceId,
        ]);
        const index = createdSourceIds.indexOf(linkedSourceId);
        if (index !== -1) createdSourceIds.splice(index, 1);
      }

      await dataSource.query(
        `DELETE FROM domain_audit_logs
         WHERE entity_type = 'VILLAGE' AND entity_id = $1::bigint`,
        [villageId],
      );
      await dataSource.query('DELETE FROM villages WHERE id = $1', [villageId]);
    }
  }, 30000);
  it('supports source search, pagination and sorting', async () => {
    const sourceId = createdSourceIds[0];

    const response = await request(http())
      .get('/api/v1/sources')
      .query({
        search: 'Updated Sources E2E Reference',
        page: 1,
        limit: 1,
        sortBy: 'title',
        sortOrder: 'DESC',
      })
      .set('Authorization', `Bearer ${viewerToken}`)
      .expect(200);

    const result = response.body as {
      items: SourceBody[];
      page: number;
      limit: number;
      total: number;
      totalPages: number;
    };

    expect(result.page).toBe(1);
    expect(result.limit).toBe(1);
    expect(result.total).toBeGreaterThanOrEqual(1);
    expect(result.totalPages).toBe(result.total);
    expect(result.items).toHaveLength(1);
    expect(result.items[0].id).toBe(sourceId);
  });

  it('rejects invalid source pagination and sorting parameters', async () => {
    for (const query of [
      { page: 0 },
      { page: -1 },
      { limit: 0 },
      { limit: 101 },
      { page: 'abc' },
      { sortBy: 'invalidColumn' },
      { sortOrder: 'INVALID' },
      { search: 'x'.repeat(151) },
    ]) {
      await request(http())
        .get('/api/v1/sources')
        .query(query)
        .set('Authorization', `Bearer ${viewerToken}`)
        .expect(400);
    }
  });

  it('allows ADMIN to delete a source', async () => {
    const sourceId = createdSourceIds[0];

    await request(http())
      .delete(`/api/v1/sources/${sourceId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(204);

    await request(http())
      .get(`/api/v1/sources/${sourceId}`)
      .set('Authorization', `Bearer ${viewerToken}`)
      .expect(404);
  });
  it('protects sources linked to history, events, heritage and landmarks', async () => {
    const governoratesResponse = await request(http())
      .get('/api/v1/governorates')
      .set('Authorization', `Bearer ${editorToken}`)
      .expect(200);

    const governorate = (
      governoratesResponse.body as { id: string; nameEn: string }[]
    ).find((item) => item.nameEn === 'Hebron');

    if (!governorate) throw new Error('Hebron governorate was not found');

    const villageResponse = await request(http())
      .post('/api/v1/villages')
      .set('Authorization', `Bearer ${editorToken}`)
      .send({
        nameAr: `Ã™â€šÃ˜Â±Ã™Å Ã˜Â© Ã˜Â§Ã˜Â®Ã˜ÂªÃ˜Â¨Ã˜Â§Ã˜Â± Ã˜Â§Ã™â€žÃ™â€¦Ã˜ÂµÃ˜Â§Ã˜Â¯Ã˜Â± ${stamp}`,
        nameEn: `Source Relations ${stamp}`,
        governorateId: governorate.id,
      })
      .expect(201);

    const villageId = (villageResponse.body as { id: string }).id;
    let sourceId: string | undefined;

    try {
      const sourceResponse = await request(http())
        .post('/api/v1/sources')
        .set('Authorization', `Bearer ${editorToken}`)
        .send({
          title: `Relations Source ${stamp}`,
          sourceType: 'BOOK',
          reference: `Relations reference ${stamp}`,
        })
        .expect(201);

      sourceId = (sourceResponse.body as SourceBody).id;

      const cases = [
        {
          path: 'history',
          method: 'put',
          body: {
            overview: 'Documented village history',
            sourceReference: 'Legacy history reference',
          },
        },
        {
          path: 'events',
          method: 'post',
          body: {
            title: 'Documented historical event',
            description: 'Historical event description',
            referenceYear: 1948,
            sourceReference: 'Legacy event reference',
          },
        },
        {
          path: 'heritage',
          method: 'post',
          body: {
            title: 'Traditional heritage',
            heritageType: 'TRADITION',
            description: 'Cultural heritage description',
            sourceReference: 'Legacy heritage reference',
          },
        },
        {
          path: 'landmarks',
          method: 'post',
          body: {
            nameAr: 'Ã™â€¦Ã˜Â¹Ã™â€žÃ™â€¦ Ã˜ÂªÃ˜Â§Ã˜Â±Ã™Å Ã˜Â®Ã™Å ',
            landmarkType: 'HISTORIC_BUILDING',
            sourceReference: 'Legacy landmark reference',
          },
        },
      ] as const;

      for (const testCase of cases) {
        const url = `/api/v1/villages/${villageId}/${testCase.path}`;
        const call = testCase.method === 'put'
          ? request(http()).put(url)
          : request(http()).post(url);

        const response = await call
          .set('Authorization', `Bearer ${editorToken}`)
          .send({ ...testCase.body, sourceId })
          .expect((res) => { if (res.status !== (testCase.method === 'put' ? 200 : 201)) { throw new Error(testCase.path + ': HTTP ' + res.status + ' ' + JSON.stringify(res.body)); } });

        expect((response.body as { sourceId: string }).sourceId).toBe(sourceId);

        const readResponse = await request(http())
          .get(url)
          .set('Authorization', `Bearer ${viewerToken}`)
          .expect(200);

        const records = Array.isArray(readResponse.body)
          ? readResponse.body as { sourceId: string }[]
          : [readResponse.body as { sourceId: string }];

        expect(records.some((record) => record.sourceId === sourceId)).toBe(true);
      }

      await request(http())
        .delete(`/api/v1/sources/${sourceId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(409);
    } finally {
      for (const table of [
        'village_histories',
        'village_historical_events',
        'village_cultural_heritage',
        'village_landmarks',
      ]) {
        await dataSource.query(`DELETE FROM ${table} WHERE village_id = $1`, [
          villageId,
        ]);
      }

      if (sourceId) {
        await dataSource.query(
          `DELETE FROM domain_audit_logs
           WHERE entity_type = 'SOURCE' AND entity_id = $1::bigint`,
          [sourceId],
        );
        await dataSource.query('DELETE FROM sources WHERE id = $1', [sourceId]);
      }

      await dataSource.query(
        `DELETE FROM domain_audit_logs
         WHERE entity_type = 'VILLAGE' AND entity_id = $1::bigint`,
        [villageId],
      );
      await dataSource.query('DELETE FROM villages WHERE id = $1', [villageId]);
    }
  }, 30000);

});