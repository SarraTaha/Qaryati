import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Server } from 'node:http';
import request from 'supertest';
import { DataSource } from 'typeorm';

import { AppModule } from '../src/app.module';
import { correlationIdMiddleware } from '../src/common/correlation-id.middleware';
import { HttpExceptionFilter } from '../src/common/http-exception.filter';

interface AuthBody {
  accessToken: string;
}

interface IdBody {
  id: string;
  villageId: string;
}

interface GovernorateBody {
  id: string;
  nameEn: string;
}

describe('Village History and Heritage (e2e)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let villageId: string | null = null;

  const stamp = Date.now();
  const password = 'StrongPass123!';

  const emails = {
    admin: `history.admin.${stamp}@example.com`,
    editor: `history.editor.${stamp}@example.com`,
    viewer: `history.viewer.${stamp}@example.com`,
  };

  const tokens = {
    admin: '',
    editor: '',
    viewer: '',
  };

  const http = (): Server => app.getHttpServer() as Server;

  const route = (section: string): string =>
    `/api/v1/villages/${villageId}/${section}`;

  const missingVillageId = '999999999999999999';

  const eventBody = {
    title: 'Test Historical Event',
    description: 'A documented test event',
    referenceYear: 1950,
    sourceReference: 'E2E test source',
  };

  const landmarkBody = {
    nameAr: 'معلم تجريبي',
    nameEn: 'Test Landmark',
    landmarkType: 'HISTORIC_BUILDING',
    description: 'A sample historical landmark',
    sourceReference: 'E2E test source',
  };

  const heritageBody = {
    title: 'Test Cultural Tradition',
    heritageType: 'TRADITION',
    description: 'A sample cultural tradition',
    sourceReference: 'E2E test source',
  };

  const historyBody = {
    overview: 'Documented historical overview for testing',
    sourceReference: 'E2E test source',
  };

  const createUser = async (
    email: string,
    role: 'ADMIN' | 'EDITOR' | null,
  ): Promise<string> => {
    await request(http())
      .post('/api/v1/auth/register')
      .send({
        email,
        fullName: 'History E2E Test',
        password,
      })
      .expect(201);

    if (role) {
      await dataSource.query(
        `INSERT INTO user_roles (user_id, role_id)
         SELECT u.id, r.id
         FROM users u
         CROSS JOIN roles r
         WHERE u.email = $1 AND r.name = $2`,
        [email, role],
      );
    }

    const response = await request(http())
      .post('/api/v1/auth/login')
      .send({ email, password })
      .expect(200);

    return (response.body as AuthBody).accessToken;
  };

  beforeAll(async () => {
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

    tokens.admin = await createUser(emails.admin, 'ADMIN');
    tokens.editor = await createUser(emails.editor, 'EDITOR');
    tokens.viewer = await createUser(emails.viewer, null);

    const response = await request(http())
      .get('/api/v1/governorates')
      .set('Authorization', `Bearer ${tokens.viewer}`)
      .expect(200);

    const governorates = response.body as GovernorateBody[];

    if (!governorates.length) {
      throw new Error('No governorates available for E2E setup');
    }

    const governorateId = governorates[0].id;

    const village = await request(http())
      .post('/api/v1/villages')
      .set('Authorization', `Bearer ${tokens.editor}`)
      .send({
        nameAr: `قرية اختبار التراث ${stamp}`,
        governorateId,
      })
      .expect(201);

    villageId = (village.body as IdBody).id;
  });

  afterAll(async () => {
    try {
      if (dataSource?.isInitialized && villageId) {
        // Remove children before the village:
        // their foreign keys use ON DELETE RESTRICT.
        for (const table of [
          'village_cultural_heritage',
          'village_landmarks',
          'village_historical_events',
          'village_histories',
          'village_alternative_names',
        ]) {
          await dataSource.query(`DELETE FROM ${table} WHERE village_id = $1`, [
            villageId,
          ]);
        }

        await dataSource.query('DELETE FROM villages WHERE id = $1', [
          villageId,
        ]);
      }

      if (dataSource?.isInitialized) {
        // Remove audit records belonging to this test's users
        // before deleting users referenced by the audit foreign key.
        await dataSource.query(
          `DELETE FROM domain_audit_logs
           WHERE actor_user_id IN (
             SELECT id FROM users WHERE email = ANY($1::text[])
           )`,
          [Object.values(emails)],
        );

        await dataSource.query(
          'DELETE FROM users WHERE email = ANY($1::text[])',
          [Object.values(emails)],
        );
      }
    } finally {
      if (app) {
        await app.close();
      }
    }
  });

  describe('Authentication and permissions', () => {
    for (const section of ['history', 'events', 'landmarks', 'heritage']) {
      it(`rejects unauthenticated GET ${section} (401)`, async () => {
        await request(http()).get(route(section)).expect(401);
      });
    }

    it('rejects VIEWER writing history (403)', async () => {
      await request(http())
        .put(route('history'))
        .set('Authorization', `Bearer ${tokens.viewer}`)
        .send(historyBody)
        .expect(403);
    });

    for (const [section, body] of [
      ['events', eventBody],
      ['landmarks', landmarkBody],
      ['heritage', heritageBody],
    ] as const) {
      it(`rejects VIEWER creating ${section} (403)`, async () => {
        await request(http())
          .post(route(section))
          .set('Authorization', `Bearer ${tokens.viewer}`)
          .send(body)
          .expect(403);
      });
    }
  });

  describe('Village history', () => {
    it('returns 404 when history does not exist', async () => {
      await request(http())
        .get(route('history'))
        .set('Authorization', `Bearer ${tokens.viewer}`)
        .expect(404);
    });

    it('rejects blank historical overview (400)', async () => {
      await request(http())
        .put(route('history'))
        .set('Authorization', `Bearer ${tokens.editor}`)
        .send({
          overview: '   ',
          sourceReference: 'Test archive',
        })
        .expect(400);
    });

    it('rejects missing source reference (400)', async () => {
      await request(http())
        .put(route('history'))
        .set('Authorization', `Bearer ${tokens.editor}`)
        .send({ overview: 'Valid historical overview' })
        .expect(400);
    });

    it('lets EDITOR create history (200)', async () => {
      const response = await request(http())
        .put(route('history'))
        .set('Authorization', `Bearer ${tokens.editor}`)
        .send(historyBody)
        .expect(200);

      expect(response.body as IdBody).toMatchObject({
        villageId,
        ...historyBody,
      });
    });

    it('lets VIEWER read saved history (200)', async () => {
      const response = await request(http())
        .get(route('history'))
        .set('Authorization', `Bearer ${tokens.viewer}`)
        .expect(200);

      expect(response.body as IdBody).toMatchObject({
        villageId,
        ...historyBody,
      });
    });

    it('prevents silently overwriting history (409)', async () => {
      await request(http())
        .put(route('history'))
        .set('Authorization', `Bearer ${tokens.editor}`)
        .send({
          overview: 'Attempted replacement',
          sourceReference: 'Another source',
        })
        .expect(409);
    });
  });

  describe('Historical events', () => {
    it('rejects events without chronology (400)', async () => {
      await request(http())
        .post(route('events'))
        .set('Authorization', `Bearer ${tokens.editor}`)
        .send({
          title: 'Event without date',
          description: 'Missing temporal information',
          sourceReference: 'Test source',
        })
        .expect(400);
    });

    it('rejects invalid calendar dates (400)', async () => {
      await request(http())
        .post(route('events'))
        .set('Authorization', `Bearer ${tokens.editor}`)
        .send({
          ...eventBody,
          eventDate: '2026-02-30',
        })
        .expect(400);
    });

    it('rejects missing title (400)', async () => {
      const { title: _title, ...withoutTitle } = eventBody;
      void _title;

      await request(http())
        .post(route('events'))
        .set('Authorization', `Bearer ${tokens.editor}`)
        .send(withoutTitle)
        .expect(400);
    });

    it('lets EDITOR create a historical event (201)', async () => {
      const response = await request(http())
        .post(route('events'))
        .set('Authorization', `Bearer ${tokens.editor}`)
        .send(eventBody)
        .expect(201);

      expect(response.body as IdBody).toMatchObject({
        villageId,
        ...eventBody,
      });
    });

    it('lets VIEWER list historical events (200)', async () => {
      const response = await request(http())
        .get(route('events'))
        .set('Authorization', `Bearer ${tokens.viewer}`)
        .expect(200);

      expect(response.body).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            villageId,
            title: eventBody.title,
          }),
        ]),
      );
    });
  });

  describe('Landmarks', () => {
    it('rejects invalid landmark type (400)', async () => {
      await request(http())
        .post(route('landmarks'))
        .set('Authorization', `Bearer ${tokens.editor}`)
        .send({
          ...landmarkBody,
          landmarkType: 'INVALID_TYPE',
        })
        .expect(400);
    });

    it('rejects incomplete coordinates (400)', async () => {
      await request(http())
        .post(route('landmarks'))
        .set('Authorization', `Bearer ${tokens.editor}`)
        .send({
          ...landmarkBody,
          latitude: '31.500000',
        })
        .expect(400);
    });

    it('rejects out-of-range coordinates (400)', async () => {
      await request(http())
        .post(route('landmarks'))
        .set('Authorization', `Bearer ${tokens.editor}`)
        .send({
          ...landmarkBody,
          latitude: '99.000000',
          longitude: '35.000000',
        })
        .expect(400);
    });

    it('lets EDITOR create a landmark (201)', async () => {
      const response = await request(http())
        .post(route('landmarks'))
        .set('Authorization', `Bearer ${tokens.editor}`)
        .send(landmarkBody)
        .expect(201);

      expect(response.body as IdBody).toMatchObject({
        villageId,
        ...landmarkBody,
      });
    });

    it('lets VIEWER list landmarks (200)', async () => {
      const response = await request(http())
        .get(route('landmarks'))
        .set('Authorization', `Bearer ${tokens.viewer}`)
        .expect(200);

      expect(response.body).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            villageId,
            nameEn: landmarkBody.nameEn,
          }),
        ]),
      );
    });
  });

  describe('Cultural heritage', () => {
    it('rejects invalid heritage type (400)', async () => {
      await request(http())
        .post(route('heritage'))
        .set('Authorization', `Bearer ${tokens.editor}`)
        .send({
          ...heritageBody,
          heritageType: 'INVALID_TYPE',
        })
        .expect(400);
    });

    it('rejects missing description (400)', async () => {
      await request(http())
        .post(route('heritage'))
        .set('Authorization', `Bearer ${tokens.editor}`)
        .send({
          title: 'Test tradition',
          heritageType: 'TRADITION',
          sourceReference: 'Test source',
        })
        .expect(400);
    });

    it('lets EDITOR create cultural heritage (201)', async () => {
      const response = await request(http())
        .post(route('heritage'))
        .set('Authorization', `Bearer ${tokens.editor}`)
        .send(heritageBody)
        .expect(201);

      expect(response.body as IdBody).toMatchObject({
        villageId,
        ...heritageBody,
      });
    });

    it('lets VIEWER list cultural heritage (200)', async () => {
      const response = await request(http())
        .get(route('heritage'))
        .set('Authorization', `Bearer ${tokens.viewer}`)
        .expect(200);

      expect(response.body as IdBody[]).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            villageId,
            title: heritageBody.title,
          }),
        ]),
      );
    });
  });

  describe('Unknown villages and invalid IDs', () => {
    for (const section of ['history', 'events', 'landmarks', 'heritage']) {
      it(`returns 404 for missing village in ${section}`, async () => {
        await request(http())
          .get(`/api/v1/villages/${missingVillageId}/${section}`)
          .set('Authorization', `Bearer ${tokens.viewer}`)
          .expect(404);
      });

      it(`rejects invalid village ID in ${section} (400)`, async () => {
        await request(http())
          .get(`/api/v1/villages/abc/${section}`)
          .set('Authorization', `Bearer ${tokens.viewer}`)
          .expect(400);
      });
    }
  });
});
