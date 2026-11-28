# Qaryati — Deployment and Operations Guide

## Overview

Qaryati runs as a Docker Compose stack containing three services:

- `postgres`: PostgreSQL 17 database.
- `backend`: NestJS REST API.
- `frontend`: React application served through its container.

This guide documents the existing Docker Compose setup for local development and demonstration. It does not claim that the stack is production-hardened.

## Prerequisites

- Docker Desktop with Docker Engine running.
- Docker Compose.
- A local copy of the Qaryati repository.

## Environment Configuration

From the repository root, create the environment file:

```powershell
Copy-Item .env.example .env
```

Set secure values for `POSTGRES_PASSWORD` and `JWT_ACCESS_SECRET` before starting the stack.

The JWT access secret must contain at least 32 characters.

Do not commit `.env` files, database passwords, JWT secrets or access tokens to Git.

Optional settings include:

- `POSTGRES_PORT` (default: 5432)
- `BACKEND_PORT` (default: 3000)
- `FRONTEND_PORT` (default: 5173)
- `FRONTEND_ORIGIN` (default: `http://localhost:5173`)
- `THROTTLE_LIMIT` (default: 100)
- `THROTTLE_TTL_MS` (default: 60000)

The higher rate limit used during isolated load testing is not the normal deployment default.

## Start the Stack

Run from the repository root:

```powershell
docker compose up --build -d
```

Docker Compose waits for PostgreSQL to pass its health check before starting the backend.

The backend container's entrypoint is configured to apply pending TypeORM migrations before starting the API.

## Verify Services

Check container status:

```powershell
docker compose ps
```

Check the backend health endpoint:

```powershell
Invoke-WebRequest http://localhost:3000/api/v1/health
```

Check the following URLs:

- Frontend: `http://localhost:5173`
- Backend health: `http://localhost:3000/api/v1/health`
- Swagger: `http://localhost:3000/api/docs`

The ports may differ if overridden through environment variables.

Inspect logs if a service fails:

```powershell
docker compose logs --tail=100 backend
docker compose logs --tail=100 postgres
```

## Stop and Restart

Stop running services while preserving the database volume:

```powershell
docker compose stop
```

Restart existing services:

```powershell
docker compose start
```

Stop and remove containers while preserving volumes:

```powershell
docker compose down
```

**Never use `docker compose down -v` when database data must be preserved.** That command can delete the PostgreSQL volume.

## Database Persistence and Recovery

PostgreSQL data is stored in the named Docker volume `postgres-data`.

The volume normally survives stopping and removing containers without the `-v` flag.

Persistent volumes are not a substitute for tested database backups. Backups and restore procedures must be established before using the stack for important data.

## Performance Testing

Performance testing uses an isolated database and Grafana k6 scripts from `load-tests/`.

Do not execute write-heavy load tests against the main application database or a shared production database.

Results and methodology are documented in:

- [Performance Baseline](performance-baseline.md)
- [Performance Optimization Report](performance-report.md)
- [Village Search Optimization ADR](adr/007-optimize-village-search-pagination.md)


## Authentication, Rate Limiting, and Testing

- **Authentication & Secrets:** Passwords are hashed with Argon2id. Access tokens are short-lived JWTs (`JWT_ACCESS_TTL`, default `15m`), and refresh tokens rotate on every `/api/v1/auth/refresh` call with only SHA-256 hashes stored in PostgreSQL. CORS is restricted to `FRONTEND_ORIGIN`.
- **Rate Limiting:** Global throttling defaults to `100` requests per `60000` ms (`THROTTLE_LIMIT` / `THROTTLE_TTL_MS`). Startup schema validation (`environment.schema.ts`) blocks limits above `100` when `NODE_ENV=production` while permitting higher limits in isolated `test` or `development` load-testing runs.
- **Verification Commands:** Run `pnpm lint`, `pnpm build`, `pnpm --filter @qaryati/backend test` (unit), `pnpm --filter @qaryati/backend migration:show` (migrations), and `pnpm --filter @qaryati/backend test:e2e -- --runInBand --testTimeout=30000` (database-backed E2E).

## Database Indexing Strategy

Qaryati uses targeted B-tree primary, unique, and foreign-key indexes across its migrations:

- **Identity & Auth:** Unique index on `LOWER(email)` in `users`, and indexes on `token_hash` (unique) and `user_id` in `refresh_tokens` for fast authentication and session revocation.
- **Villages & Domain Data:** Indexes on `governorate_id` in `villages`, `village_id` and `(village_id, name, name_type, language_code)` in `village_alternative_names`, `(village_id, reference_year, source_reference)` in `population_records`, and `(entity_type, entity_id)` / `actor_user_id` in `domain_audit_logs`.
- **Write Cost Trade-off & Search Decision:** Every index adds `INSERT`/`UPDATE` overhead and WAL volume, especially because domain mutations also write to `domain_audit_logs`. The earlier experiment with approximately 5,000 villages did not justify retaining the experimental trigram indexes at that stage. However, subsequent controlled benchmarks with 50,000 villages and 50,000 alternative names demonstrated substantial improvements when combining a two-branch `UNION` search query with PostgreSQL `pg_trgm` GIN indexes.

- **Trigram Search Indexes:** Migration `1761640000000-add-village-trigram-indexes.ts` enables `pg_trgm` and creates GIN indexes on `villages.name_ar`, `villages.name_en`, and `village_alternative_names.name` using `gin_trgm_ops`. The optimized query retains the `MATERIALIZED` CTE for exact totals and pagination while restructuring canonical and alternative-name matching into two `UNION` branches.

- **Measured Performance:** Across five baseline and five optimized k6 runs, median average latency decreased by 80.6% for selective search and 80.7% for medium-selectivity search. Overall average latency decreased by 47.9% under the tested workload. Both HTTP benchmark configurations used equivalent experimental trigram indexes, so these results measure query restructuring in an indexed environment rather than the isolated effect of index creation.

- **Deployment Considerations:** The migration uses regular `CREATE INDEX` statements, which can temporarily block writes during index creation. GIN index storage and write-maintenance costs have not yet been quantified. The migration rollback removes the three indexes while retaining the shared `pg_trgm` extension. See the [Performance Optimization Report](performance-report.md) and [ADR 007](adr/007-optimize-village-search-pagination.md) for methodology, results, and limitations.


## Security and Production Limitations

The current Compose setup is appropriate for local development and demonstration. Before public production deployment, the team should address:

- HTTPS and reverse-proxy configuration.
- Restricting public access to PostgreSQL.
- Secure secret management and credential rotation.
- Database backup and restore verification.
- Logging, monitoring and operational alerting.
- Appropriate network access restrictions and production configuration.

These production controls are recommendations, not claims about functionality already implemented.
## Local Release Verification — November 25, 2026

A clean Docker Compose deployment was successfully verified using the isolated project `qaryati-release-check` and a new PostgreSQL database named `qaryati_release_test`.

The standard deployment configuration was used without the performance-testing override.

### Verified Results

| Component | Result |
|---|---|
| Backend image build | Successful |
| Frontend image build | Successful |
| PostgreSQL container | Healthy |
| Backend container | Healthy |
| Frontend container | Running |
| Database migrations | 15/15 applied |
| Trigram indexes | 3/3 present |
| Backend health endpoint | HTTP 200 |
| Database connectivity | Up |
| Frontend HTTP availability | HTTP 200 |
| Configured CORS origin | Verified |

### Rate-Limit Verification

The standard deployment configuration used a limit of 100 requests per 60 seconds.

A sequence of 110 requests to the backend health endpoint produced:

- 100 HTTP 200 responses.
- 10 HTTP 429 responses.

After waiting 65 seconds, the health endpoint returned HTTP 200 again, confirming recovery after the rate-limit window.

### Docker Functional Verification

Additional functional verification was completed on November 25, 2026, using the isolated `qaryati-release-check` Docker Compose project with PostgreSQL 17.11 and the backend exposed on port 3002.

Three temporary test accounts were registered through the authentication API. The initial ADMIN role was provisioned directly in the isolated test database because no existing administrator account was available. The EDITOR role was subsequently assigned through the official role-management API.

| Functional check | Expected | Actual | Result |
|---|---|---|---|
| Registration (three accounts) | HTTP 201 | HTTP 201 | PASS |
| Login (three accounts) | HTTP 200 | HTTP 200 | PASS |
| ADMIN role recognition | ADMIN present | ADMIN present | PASS |
| ADMIN assigns EDITOR role | HTTP 200 | HTTP 200 | PASS |
| ADMIN lists users | HTTP 200 | HTTP 200 | PASS |
| EDITOR lists users | HTTP 403 | HTTP 403 | PASS |
| VIEWER lists users | HTTP 403 | HTTP 403 | PASS |
| ADMIN creates village | HTTP 201 | HTTP 201 | PASS |
| EDITOR creates village | HTTP 201 | HTTP 201 | PASS |
| VIEWER creates village | HTTP 403 | HTTP 403 | PASS |
| Arabic village search (VIEWER) | HTTP 200, 2 matches | HTTP 200, 2 matches | PASS |
| English village search (VIEWER) | HTTP 200, 2 matches | HTTP 200, 2 matches | PASS |

Both Arabic and English searches returned the same two test villages using the paginated search endpoint. UTF-8 encoding was explicitly used when submitting Arabic village names.

All executed functional checks passed. Test accounts and village records were created only in the isolated release-verification database. No credentials, secrets, or access tokens are included in this documentation.

### Verification Scope

The deployment verification confirms successful local container startup, automatic migration execution, database connectivity, frontend HTTP availability, rate-limit enforcement, authentication, tested role-based access controls, village creation authorization, and Arabic and English paginated village search.

It does not establish complete frontend functionality, exhaustive API authorization coverage, production capacity, or production security readiness. Village update authorization and alternative-name search were not exercised in this Docker functional verification. The academic release was subsequently published as v1.0.0 after approved integration into main; this does not expand the Docker verification scope.

Additional benchmark results and limitations are documented in Sections 11.15 and 11.16 of the [Performance Optimization Report](performance-report.md).

## First ADMIN Account Bootstrap
On a fresh database, register the intended administrator through POST /api/v1/auth/register using a strong private password. Registration creates a VIEWER and hashes the password with Argon2id. A trusted database operator must then grant ADMIN to that verified account using the existing users, roles, and user_roles tables. Never publish credentials or expose a public role-promotion endpoint. Log in again to obtain a session with the updated role.
```sql
BEGIN;
INSERT INTO user_roles (user_id, role_id)
SELECT u.id, r.id FROM users u CROSS JOIN roles r
WHERE lower(u.email) = lower('REPLACE_WITH_VERIFIED_ADMIN_EMAIL')
AND u.is_active = TRUE AND u.deleted_at IS NULL AND r.name = 'ADMIN'
ON CONFLICT (user_id, role_id) DO NOTHING;
COMMIT;
```
