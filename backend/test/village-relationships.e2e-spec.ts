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

interface VillageBody {
  id: string;
  nameAr: string;
}

interface GovernorateBody {
  id: string;
  nameEn: string;
}

interface RelationshipBody {
  id: string;
  villageId: string;
  relatedVillageId: string | null;
  relatedPlaceName: string | null;
  relationshipType: string;
  createdAt: string;
}

/**
 * DATABASE REQUIRED:
 * PostgreSQL must be running with all migrations applied.
 * Tests create isolated users, villages and relationships.
 * Created records are removed after testing.
 */
describe('Village Relationships (e2e, requires database)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let sourceVillageId: string;
  let targetVillageId: string;
  let governorateId: string;

  const createdVillageIds: string[] = [];
  const stamp = `${Date.now()}-${process.pid}`;
  const password = 'StrongPass123!';
  const emails = {
    admin: `relationships.admin.${stamp}@example.com`,
    editor: `relationships.editor.${stamp}@example.com`,
    viewer: `relationships.viewer.${stamp}@example.com`,
  };
  const tokens = { admin: '', editor: '', viewer: '' };
  const http = (): Server => app.getHttpServer() as Server;
  const relationshipsUrl = (villageId: string): string =>
    `/api/v1/villages/${villageId}/relationships`;

  const createUser = async (
    email: string,
    role: 'ADMIN' | 'EDITOR' | null,
  ): Promise<string> => {
    await request(http())
      .post('/api/v1/auth/register')
      .send({ email, fullName: 'Village Relationship Test', password })
      .expect(201);

    if (role) {
      await dataSource.query(
        `INSERT INTO user_roles (user_id, role_id)
         SELECT u.id, r.id FROM users u CROSS JOIN roles r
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

  const createVillage = async (nameAr: string): Promise<string> => {
    const response = await request(http())
      .post('/api/v1/villages')
      .set('Authorization', `Bearer ${tokens.admin}`)
      .send({ nameAr, governorateId })
      .expect(201);
    const id = (response.body as VillageBody).id;
    createdVillageIds.push(id);
    return id;
  };

  const postRelationship = (
    token: string,
    villageId: string,
    body: Record<string, unknown>,
  ) =>
    request(http())
      .post(relationshipsUrl(villageId))
      .set('Authorization', `Bearer ${token}`)
      .send(body);

  const getRelationships = (token: string, villageId: string) =>
    request(http())
      .get(relationshipsUrl(villageId))
      .set('Authorization', `Bearer ${token}`);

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
    const hebron = (response.body as GovernorateBody[]).find(
      (item) => item.nameEn === 'Hebron',
    );
    if (!hebron) {
      throw new Error('Hebron governorate was not found');
    }
    governorateId = hebron.id;
    sourceVillageId = await createVillage(`قرية المصدر ${stamp}`);
    targetVillageId = await createVillage(`قرية الهدف ${stamp}`);
  });

  afterAll(async () => {
    if (dataSource?.isInitialized) {
      try {
        if (createdVillageIds.length > 0) {
          // Delete relationships first because both village FKs use RESTRICT.
          await dataSource.query(
            `DELETE FROM village_geographic_relationships
             WHERE village_id = ANY($1::bigint[])
                OR related_village_id = ANY($1::bigint[])`,
            [createdVillageIds],
          );
          await dataSource.query(
            `DELETE FROM villages WHERE id = ANY($1::bigint[])`,
            [createdVillageIds],
          );
        }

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
          `DELETE FROM users WHERE email = ANY($1::text[])`,
          [Object.values(emails)],
        );
      } finally {
        await app.close();
      }
    } else if (app) {
      await app.close();
    }
  });

  describe('POST /villages/:villageId/relationships', () => {
    it('allows EDITOR to create a nearby named-place relationship', async () => {
      const response = await postRelationship(tokens.editor, sourceVillageId, {
        relationshipType: 'NEARBY',
        relatedPlaceName: `NearbyPlace-${stamp}`,
      }).expect(201);
      expect(response.body).toMatchObject({
        villageId: sourceVillageId,
        relatedVillageId: null,
        relatedPlaceName: `NearbyPlace-${stamp}`,
        relationshipType: 'NEARBY',
      });
      expect(typeof (response.body as RelationshipBody).id).toBe('string');
    });

    it('allows ADMIN to create a relationship with another village', async () => {
      const response = await postRelationship(tokens.admin, sourceVillageId, {
        relationshipType: 'NEARBY',
        relatedVillageId: targetVillageId,
      }).expect(201);
      expect(response.body).toMatchObject({
        villageId: sourceVillageId,
        relatedVillageId: targetVillageId,
        relatedPlaceName: null,
        relationshipType: 'NEARBY',
      });
    });

    it('supports a named administrative relationship', async () => {
      const response = await postRelationship(tokens.editor, sourceVillageId, {
        relationshipType: 'ADMINISTERED_BY',
        relatedPlaceName: `Local Council ${stamp}`,
      }).expect(201);
      expect(response.body).toMatchObject({
        villageId: sourceVillageId,
        relatedPlaceName: `Local Council ${stamp}`,
        relationshipType: 'ADMINISTERED_BY',
      });
    });

    it('rejects a duplicate relationship (409)', async () => {
      await postRelationship(tokens.editor, sourceVillageId, {
        relationshipType: 'NEARBY',
        relatedPlaceName: `NearbyPlace-${stamp}`,
      }).expect(409);
    });

    it('rejects the same named relationship ignoring whitespace and case', async () => {
      await postRelationship(tokens.editor, sourceVillageId, {
        relationshipType: 'NEARBY',
        relatedPlaceName: `  nearbyplace-${stamp}  `,
      }).expect(409);
    });

    it('rejects both target fields (400)', async () => {
      await postRelationship(tokens.editor, sourceVillageId, {
        relationshipType: 'NEARBY',
        relatedVillageId: targetVillageId,
        relatedPlaceName: 'Hebron',
      }).expect(400);
    });

    it('rejects missing target fields (400)', async () => {
      await postRelationship(tokens.editor, sourceVillageId, {
        relationshipType: 'NEARBY',
      }).expect(400);
    });

    it('rejects self-reference (400)', async () => {
      await postRelationship(tokens.editor, sourceVillageId, {
        relationshipType: 'NEARBY',
        relatedVillageId: sourceVillageId,
      }).expect(400);
    });

    it('rejects invalid relationship type (400)', async () => {
      await postRelationship(tokens.editor, sourceVillageId, {
        relationshipType: 'INVALID',
        relatedPlaceName: 'Hebron',
      }).expect(400);
    });

    it.each(['0', '-1', 'abc', '9223372036854775808'])(
      'rejects invalid relatedVillageId %s (400)',
      async (id) => {
        await postRelationship(tokens.editor, sourceVillageId, {
          relationshipType: 'NEARBY',
          relatedVillageId: id,
        }).expect(400);
      },
    );

    it('rejects unknown related village (404)', async () => {
      await postRelationship(tokens.editor, sourceVillageId, {
        relationshipType: 'NEARBY',
        relatedVillageId: '9223372036854775807',
      }).expect(404);
    });

    it('rejects invalid locality name (400)', async () => {
      await postRelationship(tokens.editor, sourceVillageId, {
        relationshipType: 'NEARBY',
        relatedPlaceName: '  ',
      }).expect(400);
    });

    it('rejects unknown DTO properties (400)', async () => {
      await postRelationship(tokens.editor, sourceVillageId, {
        relationshipType: 'NEARBY',
        relatedPlaceName: 'Example',
        unexpected: true,
      }).expect(400);
    });

    it('rejects sourceReference because it is not stored (400)', async () => {
      await postRelationship(tokens.editor, sourceVillageId, {
        relationshipType: 'NEARBY',
        relatedPlaceName: 'Reference Test',
        sourceReference: 'Municipal geographic records',
      }).expect(400);
    });

    it('rejects a missing source village (404)', async () => {
      await postRelationship(tokens.editor, '9223372036854775807', {
        relationshipType: 'NEARBY',
        relatedPlaceName: 'Example',
      }).expect(404);
    });

    it('rejects invalid source village ID (400)', async () => {
      await postRelationship(tokens.editor, 'abc', {
        relationshipType: 'NEARBY',
        relatedPlaceName: 'Example',
      }).expect(400);
    });

    it('rejects unauthenticated POST (401)', async () => {
      await request(http())
        .post(relationshipsUrl(sourceVillageId))
        .send({
          relationshipType: 'NEARBY',
          relatedPlaceName: 'Unauthorized Test',
        })
        .expect(401);
    });

    it('rejects VIEWER POST (403)', async () => {
      await postRelationship(tokens.viewer, sourceVillageId, {
        relationshipType: 'NEARBY',
        relatedPlaceName: 'Viewer Test',
      }).expect(403);
    });
  });

  describe('GET /villages/:villageId/relationships', () => {
    it('allows VIEWER to retrieve the relationships (200)', async () => {
      const response = await getRelationships(
        tokens.viewer,
        sourceVillageId,
      ).expect(200);
      const rows = response.body as RelationshipBody[];
      expect(Array.isArray(rows)).toBe(true);
      expect(rows).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            villageId: sourceVillageId,
            relatedVillageId: targetVillageId,
            relationshipType: 'NEARBY',
          }),
          expect.objectContaining({
            villageId: sourceVillageId,
            relatedPlaceName: `NearbyPlace-${stamp}`,
          }),
        ]),
      );
      for (const row of rows) {
        expect(typeof row.id).toBe('string');
      }
    });

    it('returns relationships in deterministic order', async () => {
      const response = await getRelationships(
        tokens.viewer,
        sourceVillageId,
      ).expect(200);
      const rows = response.body as RelationshipBody[];
      const sorted = [...rows].sort(
        (a, b) =>
          a.relationshipType.localeCompare(b.relationshipType) ||
          (BigInt(a.id) < BigInt(b.id)
            ? -1
            : BigInt(a.id) > BigInt(b.id)
              ? 1
              : 0),
      );
      expect(rows).toEqual(sorted);
    });

    it('returns an empty array for a village without relationships', async () => {
      const response = await getRelationships(
        tokens.viewer,
        targetVillageId,
      ).expect(200);
      expect(response.body).toEqual([]);
    });

    it('rejects unknown village (404)', async () => {
      await getRelationships(tokens.viewer, '9223372036854775807').expect(404);
    });

    it.each(['abc', '0', '9223372036854775808'])(
      'rejects invalid village ID %s (400)',
      async (id) => {
        await getRelationships(tokens.viewer, id).expect(400);
      },
    );

    it('rejects unauthenticated GET (401)', async () => {
      await request(http()).get(relationshipsUrl(sourceVillageId)).expect(401);
    });
  });
});
