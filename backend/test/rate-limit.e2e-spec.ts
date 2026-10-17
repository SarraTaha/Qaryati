import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Server } from 'node:http';
import request from 'supertest';
import { AppModule } from '../src/app.module';

describe('Authentication rate limiting (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ transform: true }));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('limits repeated login attempts from one client', async () => {
    const server = app.getHttpServer() as Server;
    for (let attempt = 0; attempt < 10; attempt += 1) {
      await request(server)
        .post('/api/v1/auth/login')
        .send({ email: 'missing@example.com', password: 'WrongPass123!' })
        .expect(401);
    }
    await request(server)
      .post('/api/v1/auth/login')
      .send({ email: 'missing@example.com', password: 'WrongPass123!' })
      .expect(429);
  });
});
