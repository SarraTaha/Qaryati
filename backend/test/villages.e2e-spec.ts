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
  user: { id: string };
}
interface VillageBody {
  id: string;
  nameAr: string;
  nameEn: string | null;
  governorateId: string;
  latitude: string | null;
  longitude: string | null;
  locationDescription: string | null;
  createdAt: string;
  updatedAt: string;
}
interface GovernorateBody {
  id: string;
  nameEn: string;
}

interface PaginatedVillagesBody {
  items: VillageBody[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

/**
 * DATABASE REQUIRED: needs PostgreSQL with all migrations applied.
 * Run with `pnpm test:e2e`. Test users and villages are removed afterwards.
 */
describe('Villages (e2e, requires database)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let hebronId: string;
  const createdVillageIds: string[] = [];
  const stamp = Date.now();
  const password = 'StrongPass123!';
  const emails = {
    admin: `village.admin.${stamp}@example.com`,
    editor: `village.editor.${stamp}@example.com`,
    viewer: `village.viewer.${stamp}@example.com`,
  };
  const tokens = { admin: '', editor: '', viewer: '' };

  const http = (): Server => app.getHttpServer() as Server;

  const countVillages = async (): Promise<number> => {
    const rows = await dataSource.query<{ count: string }[]>(
      'SELECT count(*)::text AS count FROM villages',
    );
    return Number(rows[0].count);
  };

  /** Registers a user, grants an extra role in the DB, then logs in again. */
  const createUser = async (
    email: string,
    role: 'ADMIN' | 'EDITOR' | null,
  ): Promise<string> => {
    await request(http())
      .post('/api/v1/auth/register')
      .send({ email, fullName: 'Village Test', password })
      .expect(201);
    if (role) {
      await dataSource.query(
        `INSERT INTO user_roles (user_id, role_id)
         SELECT u.id, r.id FROM users u CROSS JOIN roles r
         WHERE u.email = $1 AND r.name = $2`,
        [email, role],
      );
    }
    // Log in after the role change so the JWT carries the new role.
    const login = await request(http())
      .post('/api/v1/auth/login')
      .send({ email, password })
      .expect(200);
    return (login.body as AuthBody).accessToken;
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

    const governorates = await request(http())
      .get('/api/v1/governorates')
      .set('Authorization', `Bearer ${tokens.viewer}`)
      .expect(200);
    hebronId = (governorates.body as GovernorateBody[]).find(
      (g) => g.nameEn === 'Hebron',
    )!.id;
  });

  afterAll(async () => {
    if (createdVillageIds.length > 0) {
      await dataSource.query(
        'DELETE FROM villages WHERE id = ANY($1::bigint[])',
        [createdVillageIds],
      );
    }
    await dataSource.query('DELETE FROM users WHERE email = ANY($1)', [
      Object.values(emails),
    ]);
    await app.close();
  });

  const createVillage = (token: string, body: Record<string, unknown>) =>
    request(http())
      .post('/api/v1/villages')
      .set('Authorization', `Bearer ${token}`)
      .send(body);

  describe('POST /villages', () => {
    it('lets an EDITOR create a village (201) with canonical values', async () => {
      const response = await createVillage(tokens.editor, {
        nameAr: '  Ø¨ÙŠØª Ø£Ù…Ø±  ',
        nameEn: 'Beit Ummar',
        governorateId: hebronId,
        latitude: '31.6204',
        longitude: 35.1171, // JSON number is accepted and stored exactly
        locationDescription: 'North of Hebron',
      }).expect(201);
      const body = response.body as VillageBody;
      createdVillageIds.push(body.id);

      expect(body).toMatchObject({
        nameAr: 'Ø¨ÙŠØª Ø£Ù…Ø±', // trimmed
        nameEn: 'Beit Ummar',
        governorateId: hebronId,
        latitude: '31.620400', // numeric(9,6) canonical form, still a string
        longitude: '35.117100',
        locationDescription: 'North of Hebron',
      });
      expect(typeof body.id).toBe('string');
      expect(new Date(body.createdAt).toString()).not.toBe('Invalid Date');
    });

    it('lets an ADMIN create a minimal village', async () => {
      const response = await createVillage(tokens.admin, {
        nameAr: 'Ù‚Ø±ÙŠØ© ØªØ¬Ø±ÙŠØ¨ÙŠØ©',
        governorateId: hebronId,
      }).expect(201);
      const body = response.body as VillageBody;
      createdVillageIds.push(body.id);

      expect(body).toMatchObject({
        nameEn: null,
        latitude: null,
        longitude: null,
        locationDescription: null,
      });
    });

    it('rejects an unauthenticated request (401)', async () => {
      await request(http())
        .post('/api/v1/villages')
        .send({ nameAr: 'x', governorateId: hebronId })
        .expect(401);
    });

    it('rejects a VIEWER (403)', async () => {
      await createVillage(tokens.viewer, {
        nameAr: 'x',
        governorateId: hebronId,
      }).expect(403);
    });

    it('rejects a governorate that does not exist (422) and stores nothing', async () => {
      const before = await countVillages();
      const response = await createVillage(tokens.editor, {
        nameAr: 'x',
        governorateId: '999999',
      }).expect(422);

      expect(response.body).toMatchObject({
        statusCode: 422,
        message: 'Governorate with id 999999 does not exist',
        error: 'Unprocessable Entity',
        path: '/api/v1/villages',
      });
      expect(
        typeof (response.body as { correlationId: string }).correlationId,
      ).toBe('string');
      expect(await countVillages()).toBe(before);
    });

    it.each([
      ['a non-numeric governorateId', { governorateId: 'abc' }],
      ['a JSON-number governorateId', { governorateId: 11 }],
      ['a zero governorateId', { governorateId: '0' }],
      ['a too-large governorateId', { governorateId: '9223372036854775808' }],
      ['a missing nameAr', { nameAr: undefined }],
      ['a blank nameAr', { nameAr: '   ' }],
      ['an unknown property', { foo: 'bar' }],
    ])('rejects %s (400)', async (_label, override) => {
      await createVillage(tokens.editor, {
        nameAr: 'x',
        governorateId: hebronId,
        ...override,
      }).expect(400);
    });

    it.each([
      ['latitude above 90', { latitude: '91', longitude: '35' }],
      ['latitude below -90', { latitude: '-90.5', longitude: '35' }],
      ['longitude above 180', { latitude: '31', longitude: '180.5' }],
      ['longitude below -180', { latitude: '31', longitude: '-181' }],
      ['non-numeric latitude', { latitude: 'abc', longitude: '35' }],
      ['more than 6 decimals', { latitude: '31.1234567', longitude: '35' }],
      ['latitude without longitude', { latitude: '31.5' }],
      ['longitude without latitude', { longitude: '35.1' }],
    ])('rejects invalid coordinates: %s (400)', async (_label, coordinates) => {
      const before = await countVillages();
      const response = await createVillage(tokens.editor, {
        nameAr: 'x',
        governorateId: hebronId,
        ...coordinates,
      }).expect(400);

      expect(JSON.stringify(response.body)).toMatch(/latitude|longitude/);
      expect(await countVillages()).toBe(before);
    });
  });

  describe('GET /villages', () => {
    it('requires authentication (401)', async () => {
      await request(http()).get('/api/v1/villages').expect(401);
    });

    it('lets a VIEWER list villages with pagination', async () => {
      const ids: string[] = [];
      let page = 1;
      let totalPages: number;

      do {
        const response = await request(http())
          .get('/api/v1/villages')
          .query({ page, limit: 100 })
          .set('Authorization', `Bearer ${tokens.viewer}`)
          .expect(200);

        const body = response.body as PaginatedVillagesBody;
        expect(Array.isArray(body.items)).toBe(true);
        expect(body.page).toBe(page);
        expect(body.limit).toBe(100);
        expect(body.total).toBeGreaterThanOrEqual(createdVillageIds.length);
        expect(body.totalPages).toBeGreaterThanOrEqual(1);

        ids.push(...body.items.map((v) => v.id));
        totalPages = body.totalPages;
        page += 1;
      } while (page <= totalPages);

      expect(ids).toEqual(expect.arrayContaining(createdVillageIds));
    });
  });

  describe('GET /villages/:id', () => {
    it('returns a village to a VIEWER', async () => {
      const id = createdVillageIds[0];
      const response = await request(http())
        .get(`/api/v1/villages/${id}`)
        .set('Authorization', `Bearer ${tokens.viewer}`)
        .expect(200);

      expect(response.body).toMatchObject({
        id,
        nameAr: 'Ø¨ÙŠØª Ø£Ù…Ø±',
        latitude: '31.620400',
      });
    });

    it('returns 404 for an unknown id', async () => {
      await request(http())
        .get('/api/v1/villages/999999999')
        .set('Authorization', `Bearer ${tokens.viewer}`)
        .expect(404);
    });

    it('returns 404 (not a database error) for the largest BIGINT', async () => {
      await request(http())
        .get('/api/v1/villages/9223372036854775807')
        .set('Authorization', `Bearer ${tokens.viewer}`)
        .expect(404);
    });

    it.each(['abc', '0', '-1', '1.5', '9223372036854775808'])(
      'returns 400 for the malformed id %p',
      async (id) => {
        await request(http())
          .get(`/api/v1/villages/${id}`)
          .set('Authorization', `Bearer ${tokens.viewer}`)
          .expect(400);
      },
    );

    it('requires authentication (401)', async () => {
      await request(http()).get('/api/v1/villages/1').expect(401);
    });
  });
});
