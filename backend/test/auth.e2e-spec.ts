import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Server } from 'node:http';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';

interface AuthBody {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  user: {
    id: string;
    email: string;
    fullName: string;
    roles: string[];
  };
}

describe('Authentication (e2e)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  const email = `afnan.auth.${Date.now()}@example.com`;
  const managedEmail = `managed.auth.${Date.now()}@example.com`;
  const password = 'StrongPass123!';

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
    dataSource = app.get(DataSource);
  });

  afterAll(async () => {
    await dataSource.query('DELETE FROM users WHERE email = ANY($1)', [
      [email, managedEmail],
    ]);
    await app.close();
  });

  it('registers a viewer without exposing the password hash', async () => {
    const response = await request(app.getHttpServer() as Server)
      .post('/api/v1/auth/register')
      .send({ email, fullName: 'Afnan Test', password })
      .expect(201);

    const body = response.body as AuthBody;
    expect(body.accessToken).toEqual(expect.any(String));
    expect(body.refreshToken).toEqual(expect.any(String));
    expect(body.user).toMatchObject({
      email,
      fullName: 'Afnan Test',
      roles: ['VIEWER'],
    });
    expect(response.text).not.toContain('passwordHash');
    expect(response.text).not.toContain(password);
  });

  it('rejects a weak registration password', async () => {
    await request(app.getHttpServer() as Server)
      .post('/api/v1/auth/register')
      .send({
        email: `weak.${email}`,
        fullName: 'Weak Password',
        password: 'password',
      })
      .expect(400);
  });

  it('rejects a duplicate email regardless of case', async () => {
    await request(app.getHttpServer() as Server)
      .post('/api/v1/auth/register')
      .send({ email: email.toUpperCase(), fullName: 'Duplicate', password })
      .expect(409);
  });

  it('rejects an incorrect password', async () => {
    await request(app.getHttpServer() as Server)
      .post('/api/v1/auth/login')
      .send({ email, password: 'WrongPass123!' })
      .expect(401);
  });

  it('logs in, protects the profile, rotates tokens, and logs out', async () => {
    await request(app.getHttpServer() as Server)
      .get('/api/v1/auth/me')
      .expect(401);

    const loginResponse = await request(app.getHttpServer() as Server)
      .post('/api/v1/auth/login')
      .send({ email, password })
      .expect(200);
    const login = loginResponse.body as AuthBody;

    await request(app.getHttpServer() as Server)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${login.accessToken}`)
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({ email, roles: ['VIEWER'] });
      });

    const refreshResponse = await request(app.getHttpServer() as Server)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: login.refreshToken })
      .expect(200);
    const refreshed = refreshResponse.body as AuthBody;
    expect(refreshed.refreshToken).not.toBe(login.refreshToken);

    await request(app.getHttpServer() as Server)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: login.refreshToken })
      .expect(401);

    await request(app.getHttpServer() as Server)
      .post('/api/v1/auth/logout')
      .send({ refreshToken: refreshed.refreshToken })
      .expect(204);

    await request(app.getHttpServer() as Server)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: refreshed.refreshToken })
      .expect(401);
  });

  it('enforces admin authorization for user and role management', async () => {
    const viewerResponse = await request(app.getHttpServer() as Server)
      .post('/api/v1/auth/register')
      .send({ email: managedEmail, fullName: 'Managed User', password })
      .expect(201);
    const viewer = viewerResponse.body as AuthBody;

    await request(app.getHttpServer() as Server)
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${viewer.accessToken}`)
      .expect(403);

    await dataSource.query(
      `INSERT INTO user_roles (user_id, role_id)
       SELECT u.id, r.id FROM users u CROSS JOIN roles r
       WHERE u.email = $1 AND r.name = 'ADMIN'
       ON CONFLICT DO NOTHING`,
      [email],
    );

    const adminLoginResponse = await request(app.getHttpServer() as Server)
      .post('/api/v1/auth/login')
      .send({ email, password })
      .expect(200);
    const admin = adminLoginResponse.body as AuthBody;
    expect(admin.user.roles).toContain('ADMIN');

    const usersResponse = await request(app.getHttpServer() as Server)
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .expect(200);
    expect(usersResponse.text).not.toContain('passwordHash');

    const assignedResponse = await request(app.getHttpServer() as Server)
      .put(`/api/v1/users/${viewer.user.id}/roles/EDITOR`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .expect(200);
    expect((assignedResponse.body as AuthBody['user']).roles).toContain(
      'EDITOR',
    );

    await request(app.getHttpServer() as Server)
      .patch(`/api/v1/users/${viewer.user.id}/status`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ isActive: false })
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({ id: viewer.user.id });
      });

    await request(app.getHttpServer() as Server)
      .post('/api/v1/auth/login')
      .send({ email: managedEmail, password })
      .expect(401);
  });
});
