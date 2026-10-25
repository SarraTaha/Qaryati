import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Server } from 'node:http';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { correlationIdMiddleware } from '../src/common/correlation-id.middleware';
import { HttpExceptionFilter } from '../src/common/http-exception.filter';
import {
  GEOCODING_PROVIDER,
  type GeocodingProvider,
} from '../src/integrations/geocoding/geocoding-provider.interface';

interface AuthBody {
  accessToken: string;
}

const location = {
  displayName: 'Hebron, Palestine',
  latitude: 31.5326,
  longitude: 35.0998,
  provider: 'nominatim',
  externalId: '123456',
};

describe('Geocoding (e2e, mocked provider)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let accessToken: string;

  const email = `geocoding.test.${Date.now()}@example.com`;
  const password = 'StrongPass123!';

  const provider: jest.Mocked<GeocodingProvider> = {
    search: jest.fn(),
  };

  const http = (): Server => app.getHttpServer() as Server;

  beforeAll(async () => {
    provider.search.mockResolvedValue([location]);

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(GEOCODING_PROVIDER)
      .useValue(provider)
      .compile();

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

    await request(http())
      .post('/api/v1/auth/register')
      .send({
        email,
        fullName: 'Geocoding Test',
        password,
      })
      .expect(201);

    const login = await request(http())
      .post('/api/v1/auth/login')
      .send({ email, password })
      .expect(200);

    accessToken = (login.body as AuthBody).accessToken;
  });

  afterAll(async () => {
    if (dataSource) {
      await dataSource.query('DELETE FROM users WHERE email = $1', [email]);
    }

    if (app) {
      await app.close();
    }
  });

  it('requires a valid JWT (401)', async () => {
    await request(http())
      .get('/api/v1/geocoding/search')
      .query({ query: 'Hebron' })
      .expect(401);
  });

  it('allows an authenticated VIEWER to search', async () => {
    const response = await request(http())
      .get('/api/v1/geocoding/search')
      .set('Authorization', `Bearer ${accessToken}`)
      .query({ query: 'Hebron' })
      .expect(200);

    expect(response.body).toEqual([location]);
    expect(provider.search.mock.calls).toContainEqual(['Hebron']);
  });

  it('rejects a missing search query (400)', async () => {
    await request(http())
      .get('/api/v1/geocoding/search')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(400);
  });

  it.each(['', ' ', 'a', 'x'.repeat(151)])(
    'rejects invalid query %p (400)',
    async (query) => {
      await request(http())
        .get('/api/v1/geocoding/search')
        .set('Authorization', `Bearer ${accessToken}`)
        .query({ query })
        .expect(400);
    },
  );

  it('rejects unknown query parameters (400)', async () => {
    await request(http())
      .get('/api/v1/geocoding/search')
      .set('Authorization', `Bearer ${accessToken}`)
      .query({ query: 'Hebron', unexpected: 'value' })
      .expect(400);
  });

  it('returns the shared project error format', async () => {
    const response = await request(http())
      .get('/api/v1/geocoding/search')
      .set('Authorization', `Bearer ${accessToken}`)
      .query({ query: 'a' })
      .expect(400);

    expect(response.body).toMatchObject({
      statusCode: 400,
      error: 'Bad Request',
    });

    expect(
      typeof (response.body as { correlationId: string }).correlationId,
    ).toBe('string');
  });

  it('uses the cache for a repeated valid search', async () => {
    const previousCalls = provider.search.mock.calls.length;

    const response = await request(http())
      .get('/api/v1/geocoding/search')
      .set('Authorization', `Bearer ${accessToken}`)
      .query({ query: '  HEBRON  ' })
      .expect(200);

    expect(response.body).toEqual([location]);
    expect(provider.search.mock.calls).toHaveLength(previousCalls);
  });
});
