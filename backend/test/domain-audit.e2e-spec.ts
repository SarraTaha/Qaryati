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

interface VillageBody {
  id: string;
  nameAr: string;
  nameEn: string | null;
  nameOrigin: string | null;
}

interface GovernorateBody {
  id: string;
  nameEn: string;
}

describe('Domain Audit (e2e, requires database)', () => {
  let app: INestApplication;
  let dataSource: DataSource;

  let actorUserId: string;
  let accessToken: string;
  let governorateId: string;
  let villageId: string | undefined;

  const stamp = Date.now();
  const email = `domain.audit.${stamp}@example.com`;
  const password = 'StrongPass123!';

  const http = (): Server => app.getHttpServer() as Server;

  beforeAll(async () => {
    // Safety: locally, use only the dedicated audit test database.
    // GitHub Actions runs against its temporary PostgreSQL service.
    const isDedicatedTestDb =
      process.env.DATABASE_NAME === 'qaryati_audit_test';

    const isGitHubActionsTestDb =
      process.env.GITHUB_ACTIONS === 'true' &&
      process.env.DATABASE_NAME === 'qaryati';

    if (!isDedicatedTestDb && !isGitHubActionsTestDb) {
      throw new Error(
        'Domain Audit E2E requires qaryati_audit_test locally or the GitHub Actions test database',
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
        fullName: 'Domain Audit Test',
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

    accessToken = (login.body as AuthBody).accessToken;

    const governorates = await request(http())
      .get('/api/v1/governorates')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    const hebron = (governorates.body as GovernorateBody[]).find(
      (governorate) => governorate.nameEn === 'Hebron',
    );

    if (!hebron) {
      throw new Error('Hebron governorate was not found');
    }

    governorateId = hebron.id;
  }, 30000);

  afterAll(async () => {
    if (!dataSource) {
      if (app) await app.close();
      return;
    }

    // Remove audit rows before deleting the user referenced by the FK.
    await dataSource.query(
      `DELETE FROM domain_audit_logs
       WHERE actor_user_id IN (
         SELECT id FROM users WHERE email = $1
       )`,
      [email],
    );

    if (villageId) {
      await dataSource.query('DELETE FROM villages WHERE id = $1', [villageId]);
    }

    await dataSource.query('DELETE FROM users WHERE email = $1', [email]);

    await app.close();
  }, 30000);

  it('records CREATE and UPDATE with the correct actor and values', async () => {
    const createdResponse = await request(http())
      .post('/api/v1/villages')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        nameAr: `قرية تدقيق ${stamp}`,
        nameEn: 'Audit Village Before',
        governorateId,
      })
      .expect(201);

    const createdVillage = createdResponse.body as VillageBody;
    villageId = createdVillage.id;

    const createLogs = await dataSource.getRepository(DomainAuditLog).find({
      where: {
        entityType: DomainAuditEntityType.Village,
        entityId: villageId,
        action: DomainAuditAction.Create,
      },
    });

    expect(createLogs).toHaveLength(1);
    expect(createLogs[0].actorUserId).toBe(actorUserId);
    expect(createLogs[0].changes).toMatchObject({
      nameAr: createdVillage.nameAr,
      nameEn: 'Audit Village Before',
      governorateId,
    });

    const updatedResponse = await request(http())
      .patch(`/api/v1/villages/${villageId}`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        nameEn: 'Audit Village After',
        nameOrigin: 'Audit provenance test',
      })
      .expect(200);

    const updatedVillage = updatedResponse.body as VillageBody;

    expect(updatedVillage.nameEn).toBe('Audit Village After');
    expect(updatedVillage.nameOrigin).toBe('Audit provenance test');

    const updateLogs = await dataSource.getRepository(DomainAuditLog).find({
      where: {
        entityType: DomainAuditEntityType.Village,
        entityId: villageId,
        action: DomainAuditAction.Update,
      },
    });

    expect(updateLogs).toHaveLength(1);
    expect(updateLogs[0].actorUserId).toBe(actorUserId);

    expect(updateLogs[0].changes).toMatchObject({
      before: {
        nameEn: 'Audit Village Before',
        nameOrigin: null,
      },
      after: {
        nameEn: 'Audit Village After',
        nameOrigin: 'Audit provenance test',
      },
    });
  }, 30000);
});
