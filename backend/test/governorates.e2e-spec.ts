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
interface GovernorateBody {
  id: string;
  nameAr: string;
  nameEn: string;
}

/**
 * DATABASE REQUIRED: needs PostgreSQL with all migrations applied
 * (including the seeded governorates). Run with `pnpm test:e2e`.
 */
describe('Governorates (e2e, requires database)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  const email = `gov.viewer.${Date.now()}@example.com`;
  let token: string;

  const http = (): Server => app.getHttpServer() as Server;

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

    const response = await request(http())
      .post('/api/v1/auth/register')
      .send({ email, fullName: 'Gov Viewer', password: 'StrongPass123!' })
      .expect(201);
    token = (response.body as AuthBody).accessToken;
  });

  afterAll(async () => {
    await dataSource.query('DELETE FROM users WHERE email = $1', [email]);
    await app.close();
  });

  it('GET /governorates requires authentication', async () => {
    await request(http()).get('/api/v1/governorates').expect(401);
  });

  it('lists the seeded governorates for a VIEWER', async () => {
    const response = await request(http())
      .get('/api/v1/governorates')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    const body = response.body as GovernorateBody[];

    expect(body).toHaveLength(16);
    expect(body).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ nameAr: 'الخليل', nameEn: 'Hebron' }),
      ]),
    );
    expect(typeof body[0].id).toBe('string');
  });

  it('gets one governorate by id', async () => {
    const list = await request(http())
      .get('/api/v1/governorates')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    const hebron = (list.body as GovernorateBody[]).find(
      (g) => g.nameEn === 'Hebron',
    );

    await request(http())
      .get(`/api/v1/governorates/${hebron?.id}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({ nameAr: 'الخليل', nameEn: 'Hebron' });
      });
  });

  it('returns 404 for an unknown governorate and 400 for a malformed id', async () => {
    await request(http())
      .get('/api/v1/governorates/999999')
      .set('Authorization', `Bearer ${token}`)
      .expect(404);
    await request(http())
      .get('/api/v1/governorates/abc')
      .set('Authorization', `Bearer ${token}`)
      .expect(400);
  });
});
