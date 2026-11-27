import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Server } from 'node:http';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { Village } from '../src/villages/entities/village.entity';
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
  nameOrigin: string | null;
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
  const uniqueSearch = `QaryatiSearch${stamp}`;
  const uniqueArabic = `قرية البحث ${stamp}`;
  const uniqueAlternative = `HistoricVillage${stamp}`;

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
        'DELETE FROM village_alternative_names WHERE village_id = ANY($1::bigint[])',
        [createdVillageIds],
      );
      await dataSource.query(
        'DELETE FROM villages WHERE id = ANY($1::bigint[])',
        [createdVillageIds],
      );
    }
    await dataSource.query(
      'DELETE FROM domain_audit_logs WHERE actor_user_id IN (SELECT id FROM users WHERE email = ANY($1))',
      [Object.values(emails)],
    );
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
        nameAr: '  بيت أمر  ',
        nameEn: 'Beit Ummar',
        governorateId: hebronId,
        latitude: '31.6204',
        longitude: 35.1171, // JSON number is accepted and stored exactly
        locationDescription: 'North of Hebron',
      }).expect(201);
      const body = response.body as VillageBody;
      createdVillageIds.push(body.id);

      expect(body).toMatchObject({
        nameAr: 'بيت أمر', // trimmed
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
        nameAr: 'قرية تجريبية',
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
        nameAr: 'بيت أمر',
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

  // These tests use the two villages created by the POST suite above.
  describe('PATCH /villages/:id', () => {
    it('lets an EDITOR update nameOrigin without changing other fields', async () => {
      const id = createdVillageIds[0];
      const response = await request(http())
        .patch(`/api/v1/villages/${id}`)
        .set('Authorization', `Bearer ${tokens.editor}`)
        .send({ nameOrigin: 'اسم متداول منذ زمن' })
        .expect(200);
      expect(response.body).toMatchObject({
        id,
        nameAr: 'بيت أمر',
        nameOrigin: 'اسم متداول منذ زمن',
      });
    });

    it('lets an ADMIN update the English name and both coordinates', async () => {
      const id = createdVillageIds[0];
      const response = await request(http())
        .patch(`/api/v1/villages/${id}`)
        .set('Authorization', `Bearer ${tokens.admin}`)
        .send({ nameEn: uniqueSearch, latitude: '31.5', longitude: '35.2' })
        .expect(200);
      expect(response.body).toMatchObject({
        id,
        nameEn: uniqueSearch,
        latitude: '31.500000',
        longitude: '35.200000',
      });
    });

    it('requires authentication (401)', async () => {
      await request(http())
        .patch(`/api/v1/villages/${createdVillageIds[0]}`)
        .send({ nameOrigin: 'test' })
        .expect(401);
    });

    it('forbids VIEWER (403)', async () => {
      await request(http())
        .patch(`/api/v1/villages/${createdVillageIds[0]}`)
        .set('Authorization', `Bearer ${tokens.viewer}`)
        .send({ nameOrigin: 'test' })
        .expect(403);
    });

    it('returns 404 for a missing village', async () => {
      await request(http())
        .patch('/api/v1/villages/9223372036854775807')
        .set('Authorization', `Bearer ${tokens.editor}`)
        .send({ nameOrigin: 'test' })
        .expect(404);
    });

    it.each(['abc', '0', '-1', '1.5', '9223372036854775808'])(
      'rejects invalid BIGINT id %s (400)',
      async (id) => {
        await request(http())
          .patch(`/api/v1/villages/${id}`)
          .set('Authorization', `Bearer ${tokens.admin}`)
          .send({ nameOrigin: 'test' })
          .expect(400);
      },
    );

    it.each([
      ['one coordinate', { latitude: '31' }],
      ['out-of-range latitude', { latitude: '91', longitude: '35' }],
      ['invalid longitude', { latitude: '31', longitude: 'abc' }],
      ['unknown property', { unexpected: 'value' }],
    ])('rejects %s (400) and preserves the village', async (_label, patch) => {
      const id = createdVillageIds[0];
      await request(http())
        .patch(`/api/v1/villages/${id}`)
        .set('Authorization', `Bearer ${tokens.editor}`)
        .send(patch)
        .expect(400);
      const response = await request(http())
        .get(`/api/v1/villages/${id}`)
        .set('Authorization', `Bearer ${tokens.viewer}`)
        .expect(200);
      expect(response.body).toMatchObject({
        nameEn: uniqueSearch,
        latitude: '31.500000',
        longitude: '35.200000',
      });
    });

    it('rejects a missing governorate (422)', async () => {
      await request(http())
        .patch(`/api/v1/villages/${createdVillageIds[0]}`)
        .set('Authorization', `Bearer ${tokens.admin}`)
        .send({ governorateId: '9223372036854775807' })
        .expect(422);
    });
  });

  describe('POST and GET /villages/:id/names', () => {
    const namesUrl = () => `/api/v1/villages/${createdVillageIds[0]}/names`;

    it('lets an EDITOR add a historical name and trims it', async () => {
      const response = await request(http())
        .post(namesUrl())
        .set('Authorization', `Bearer ${tokens.editor}`)
        .send({
          name: `  ${uniqueAlternative}  `,
          nameType: 'HISTORICAL',
          languageCode: 'en',
          sourceReference: 'E2E reference',
        })
        .expect(201);
      expect(response.body).toMatchObject({
        villageId: createdVillageIds[0],
        name: uniqueAlternative,
        nameType: 'HISTORICAL',
        languageCode: 'en',
      });
    });

    it('lets an ADMIN add an Arabic alternative name', async () => {
      const response = await request(http())
        .post(namesUrl())
        .set('Authorization', `Bearer ${tokens.admin}`)
        .send({
          name: uniqueArabic,
          nameType: 'ALTERNATIVE',
          languageCode: 'ar',
        })
        .expect(201);
      expect(response.body).toMatchObject({ name: uniqueArabic });
    });

    it('allows a VIEWER to read ordered alternative names', async () => {
      const response = await request(http())
        .get(namesUrl())
        .set('Authorization', `Bearer ${tokens.viewer}`)
        .expect(200);
      const names = response.body as { name: string; villageId: string }[];
      expect(names.map((entry) => entry.name)).toEqual(
        expect.arrayContaining([uniqueAlternative, uniqueArabic]),
      );
      expect(
        names.every((entry) => entry.villageId === createdVillageIds[0]),
      ).toBe(true);
    });

    it('returns 409 for a duplicate name, type and language', async () => {
      await request(http())
        .post(namesUrl())
        .set('Authorization', `Bearer ${tokens.admin}`)
        .send({
          name: uniqueAlternative,
          nameType: 'HISTORICAL',
          languageCode: 'en',
        })
        .expect(409);
    });

    it('requires authentication for POST and GET (401)', async () => {
      await request(http())
        .post(namesUrl())
        .send({ name: 'Other', nameType: 'ALTERNATIVE' })
        .expect(401);
      await request(http()).get(namesUrl()).expect(401);
    });

    it('forbids a VIEWER from posting (403)', async () => {
      await request(http())
        .post(namesUrl())
        .set('Authorization', `Bearer ${tokens.viewer}`)
        .send({ name: 'Other', nameType: 'ALTERNATIVE' })
        .expect(403);
    });

    it.each([
      ['blank name', { name: '   ', nameType: 'ALTERNATIVE' }],
      ['invalid type', { name: 'Test', nameType: 'INVALID' }],
      ['missing name', { nameType: 'ALTERNATIVE' }],
      [
        'unknown property',
        { name: 'Test', nameType: 'ALTERNATIVE', extra: true },
      ],
    ])('rejects %s (400)', async (_label, body) => {
      await request(http())
        .post(namesUrl())
        .set('Authorization', `Bearer ${tokens.editor}`)
        .send(body)
        .expect(400);
    });

    it('returns 404 for a missing village on POST and GET', async () => {
      const url = '/api/v1/villages/9223372036854775807/names';
      await request(http())
        .post(url)
        .set('Authorization', `Bearer ${tokens.editor}`)
        .send({ name: 'Other', nameType: 'ALTERNATIVE' })
        .expect(404);
      await request(http())
        .get(url)
        .set('Authorization', `Bearer ${tokens.viewer}`)
        .expect(404);
    });

    it.each(['abc', '0', '9223372036854775808'])(
      'rejects invalid village id %s on POST and GET (400)',
      async (id) => {
        const url = `/api/v1/villages/${id}/names`;
        await request(http())
          .post(url)
          .set('Authorization', `Bearer ${tokens.editor}`)
          .send({ name: 'Other', nameType: 'ALTERNATIVE' })
          .expect(400);
        await request(http())
          .get(url)
          .set('Authorization', `Bearer ${tokens.viewer}`)
          .expect(400);
      },
    );
  });

  describe('GET /villages search and pagination boundaries', () => {
    const list = (query: Record<string, string | number>) =>
      request(http())
        .get('/api/v1/villages')
        .set('Authorization', `Bearer ${tokens.viewer}`)
        .query(query);

    it('returns default pagination metadata', async () => {
      const response = await list({}).expect(200);
      const body = response.body as PaginatedVillagesBody;
      expect(Array.isArray(body.items)).toBe(true);
      expect(body.page).toBe(1);
      expect(body.limit).toBe(10);
      expect(typeof body.total).toBe('number');
      expect(typeof body.totalPages).toBe('number');
    });

    it('searches Arabic village names', async () => {
      const response = await list({ search: 'بيت أمر' }).expect(200);
      const body = response.body as PaginatedVillagesBody;
      expect(body.items.some((v) => v.id === createdVillageIds[0])).toBe(true);
    });

    it('searches English village names', async () => {
      const response = await list({ search: uniqueSearch }).expect(200);
      const body = response.body as PaginatedVillagesBody;
      expect(body.items.map((v) => v.id)).toContain(createdVillageIds[0]);
    });

    it('searches alternative names without duplicate villages', async () => {
      const response = await list({ search: uniqueAlternative }).expect(200);
      const body = response.body as PaginatedVillagesBody;
      expect(body.items.map((v) => v.id)).toContain(createdVillageIds[0]);
      expect(
        body.items.filter((v) => v.id === createdVillageIds[0]),
      ).toHaveLength(1);
    });

    it('filters by governorate ID', async () => {
      const response = await list({
        governorateId: hebronId,
        search: uniqueSearch,
      }).expect(200);
      expect(
        (response.body as PaginatedVillagesBody).items.map((v) => v.id),
      ).toContain(createdVillageIds[0]);
    });

    it('supports the maximum page size', async () => {
      const response = await list({ page: 1, limit: 100 }).expect(200);
      const body = response.body as PaginatedVillagesBody;
      expect(body.limit).toBe(100);
      expect(body.items.length).toBeLessThanOrEqual(100);
    });

    it('returns an empty page after the last page', async () => {
      const response = await list({
        search: uniqueSearch,
        page: 99999,
        limit: 1,
      }).expect(200);
      expect((response.body as PaginatedVillagesBody).items).toEqual([]);
    });

    it.each([
      ['zero page', { page: 0 }],
      ['negative page', { page: -1 }],
      ['non-numeric page', { page: 'abc' }],
      ['zero limit', { limit: 0 }],
      ['limit above 100', { limit: 101 }],
      ['invalid sortBy', { sortBy: 'DROP TABLE villages' }],
      ['invalid sortOrder', { sortOrder: 'INVALID' }],
      ['invalid governorateId', { governorateId: '9223372036854775808' }],
    ])('rejects %s (400)', async (_label, query) => {
      await list(query).expect(400);
    });

    it('sorts using a validated descending sort order', async () => {
      const response = await list({
        sortBy: 'nameEn',
        sortOrder: 'DESC',
        limit: 10,
      }).expect(200);
      expect((response.body as PaginatedVillagesBody).items).toEqual(
        expect.any(Array),
      );
    });

    const equivalenceCases = [
      {
        label: 'Arabic name',
        search: 'بيت أمر',
        sortBy: 'nameAr',
        sortOrder: 'ASC',
      },
      {
        label: 'English name',
        search: uniqueSearch,
        sortBy: 'nameEn',
        sortOrder: 'DESC',
      },
      {
        label: 'alternative name',
        search: uniqueAlternative,
        sortBy: 'createdAt',
        sortOrder: 'ASC',
      },
      {
        label: 'common search',
        search: 'قرية',
        sortBy: 'nameAr',
        sortOrder: 'DESC',
      },
      {
        label: 'governorate filter',
        search: uniqueSearch,
        sortBy: 'nameAr',
        sortOrder: 'ASC',
        governorateId: () => hebronId,
      },
      {
        label: 'out-of-range page',
        search: uniqueSearch,
        sortBy: 'nameAr',
        sortOrder: 'ASC',
        page: 99999,
        limit: 1,
      },
      {
        label: 'no matches',
        search: `NotFound${stamp}`,
        sortBy: 'nameEn',
        sortOrder: 'ASC',
      },
    ] as const;

    for (const scenario of equivalenceCases) {
      it(`matches original TypeORM query: ${scenario.label}`, async () => {
        const page = 'page' in scenario ? scenario.page : 1;
        const limit = 'limit' in scenario ? scenario.limit : 10;

        const governorateId =
          'governorateId' in scenario ? scenario.governorateId() : undefined;

        const search = scenario.search;
        const sortBy = scenario.sortBy;
        const sortOrder = scenario.sortOrder;

        const query: Record<string, string | number> = {
          search,
          sortBy,
          sortOrder,
          page,
          limit,
        };

        if (governorateId !== undefined) {
          query.governorateId = governorateId;
        }

        const response = await list(query).expect(200);
        const actual = response.body as PaginatedVillagesBody;
        if (
          scenario.label !== 'out-of-range page' &&
          scenario.label !== 'no matches'
        ) {
          expect(actual.total).toBeGreaterThan(0);
        }

        // Original implementation, used as a reference.
        const qb = dataSource
          .getRepository(Village)
          .createQueryBuilder('village');

        if (governorateId !== undefined) {
          qb.andWhere('village.governorate_id = :governorateId', {
            governorateId,
          });
        }

        const escapedSearch = search.replace(/[\\%_]/g, '\\$&');

        qb.andWhere(
          `(
            village.name_ar ILIKE :search ESCAPE '\\'
            OR village.name_en ILIKE :search ESCAPE '\\'
            OR EXISTS (
              SELECT 1
              FROM village_alternative_names alternative_name
              WHERE alternative_name.village_id = village.id
                AND alternative_name.name ILIKE :search ESCAPE '\\'
            )
          )`,
          { search: `%${escapedSearch}%` },
        );

        const expectedTotal = await qb.getCount();

        const sortColumns = {
          nameAr: 'village.name_ar',
          nameEn: 'village.name_en',
          createdAt: 'village.created_at',
        } as const;

        const expectedRows = await qb
          .orderBy(sortColumns[sortBy], sortOrder)
          .addOrderBy('village.id', 'ASC')
          .skip((page - 1) * limit)
          .take(limit)
          .getMany();

        expect(actual.items.map((item) => item.id)).toEqual(
          expectedRows.map((item) => item.id),
        );

        expect(actual.total).toBe(expectedTotal);
        expect(actual.totalPages).toBe(Math.ceil(expectedTotal / limit));
        expect(actual.page).toBe(page);
        expect(actual.limit).toBe(limit);
      });
    }

    it('treats SQL injection payload as literal search data', async () => {
      const response = await list({ search: "' OR 1=1 --" }).expect(200);
      const body = response.body as PaginatedVillagesBody;
      expect(body.items).toEqual([]);
      expect(body.total).toBe(0);
      // Verify the table remains queryable after the malicious-looking input.
      await list({ search: uniqueSearch }).expect(200);
    });

    it('treats wildcard characters as literals, not ILIKE patterns', async () => {
      const response = await list({ search: '%_%' }).expect(200);
      expect((response.body as PaginatedVillagesBody).items).toEqual([]);
    });
  });
});
