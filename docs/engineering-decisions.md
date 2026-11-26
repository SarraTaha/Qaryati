# Engineering Decisions

## Purpose

This document records engineering conventions observed in the Qaryati
backend and explains their implications for future development.

It describes the current implementation rather than proposing
unimplemented infrastructure.

## API Bootstrap and Versioning

The application uses NestJS and sets a global API prefix from
`API_PREFIX` and `API_VERSION`.

The default values produce `/api/v1`.

Swagger documentation is configured at `${API_PREFIX}/docs` and
includes Bearer authentication support.

The application enables CORS for the configured `FRONTEND_ORIGIN`,
with credentials enabled.

## Configuration

Environment variables are validated using Joi in
`src/config/environment.schema.ts`.

The schema defines defaults and validation rules for:

- Runtime environment, port, API prefix, and API version.
- Frontend origin.
- PostgreSQL connection settings and pool size.
- JWT access secret and token lifetimes.
- External geocoding provider settings.

The JWT access secret must contain at least 32 characters and is
required explicitly in production.

Development defaults are not production-ready credentials.

Application startup reads required configuration values through
NestJS `ConfigService`.

## DTO Validation

The application installs a global NestJS `ValidationPipe` with:

- `whitelist: true`
- `forbidNonWhitelisted: true`
- `transform: true`

Request DTOs define permitted fields and validation rules.

Unexpected request properties are rejected rather than silently
accepted.

The Sources API additionally validates positive BIGINT identifiers,
source metadata, pagination bounds, and allowed sorting values.

PostgreSQL BIGINT identifiers are represented as strings in API
responses to avoid JavaScript number precision loss.

## Error Responses

The global `HttpExceptionFilter` formats HTTP errors consistently.

Its response body contains:

- `statusCode`
- `message`
- `error`
- `path`
- `timestamp`
- `correlationId`

Known NestJS HTTP exceptions retain their status codes.

Unexpected exceptions return HTTP 500 with the message
`Internal server error`.

The filter formats responses; it does not itself implement
structured application logging.

## Request Correlation

The `correlationIdMiddleware` reads an incoming
`x-correlation-id` request header.

If the header is absent or empty after trimming, the middleware
generates a UUID using `randomUUID()`.

The identifier is stored in `response.locals.correlationId`
and returned in the `x-correlation-id` response header.

The HTTP exception filter includes this value in error responses.

The current middleware does not validate the format or length of a
client-supplied correlation identifier. It should not be treated
as a trusted security identity.

## Database Integrity and Transactions

PostgreSQL and TypeORM are used with explicit migrations.

Schema synchronization remains disabled.

The Sources migration adds a shared source catalog and nullable
foreign keys without modifying historical migrations.

Source foreign keys use `ON DELETE RESTRICT` to protect provenance
relationships.

Source create, update, and delete operations record domain audit
events in the same database transaction.

Source updates and deletion use pessimistic write locking.

Database constraints remain important even when DTO and service
validation exist, especially under concurrent requests.

## Testing

Jest and ts-jest discover unit specs under backend/src using
[package.json](../backend/package.json). Service specs isolate dependencies
with mocked repositories, transaction managers and provider adapters.
[E2E Jest configuration](../backend/test/jest-e2e.json) discovers Supertest
suites exercising Nest routes and real PostgreSQL persistence.

Set DATABASE_NAME to qaryati_audit_test locally with an isolated PostgreSQL
instance and matching connection settings. Apply migrations before E2E.
Migrations must not be applied to the original application database without an
explicit team decision.
Run suites serially against the shared test database. Suites create fixtures
and remove their own records where teardown is implemented.

[Auth](../backend/test/auth.e2e-spec.ts) covers account and token behavior.
[Village tests](../backend/test/villages.e2e-spec.ts) cover authorization,
validation, errors, search and pagination. Review search parity using matching
rows, counts, ordering and page boundaries. [Domain audit tests](../backend/test/domain-audit.e2e-spec.ts)
and [conflict tests](../backend/test/population-conflicts.e2e-spec.ts) check
persisted audit records and transaction behavior.

From the repository root in PowerShell:

```powershell
pnpm --dir backend exec jest --runInBand
pnpm --dir backend migration:run
pnpm --dir backend test:e2e --runInBand
pnpm --dir backend build
pnpm --dir backend exec tsc --noEmit
pnpm --dir backend lint
k6 run load-tests/villages-read.js
```

Configure the isolated API, fixtures and workload variables in the
[k6 runbook](../load-tests/README.md) before running k6.
[GitHub Actions](../.github/workflows/ci.yml) provisions PostgreSQL 17 and
runs lint, unit tests, migrations, E2E and builds for develop/main pushes and
pull requests. The workflow does not run k6. Historical benchmark results and
their provenance are in the [performance report](performance-report.md).

### Local verification

Local verification on 2026-11-25 from develop at `17f0abd` applied all 15
migrations to isolated PostgreSQL 17 and recorded 247
passing unit tests in 28 suites and 200 passing E2E tests in 12 suites
with `--runInBand`. The initial parallel E2E run had one failure
in a global village-count assertion while other suites were writing fixtures.
Use the serial invocation above for local verification. CI's current E2E
invocation does not explicitly enable serial execution.

The backend lint script invokes ESLint without `--fix`. k6 read and authenticated
write scenarios use the [workload setup and commands](../load-tests/README.md).
Use disposable data for authenticated writes and retain latency, throughput,
errors and throttling evidence separately from correctness test results.

### Historical and review evidence

The earlier Sources E2E run passed 13 tests covering CRUD, access control,
validation, pagination, search, sorting and linked-source deletion protection.
Historical measurements remain in the performance report. AI-assisted diff
review notes are review observations and do not count as executed tests.

## Logging Boundaries

Request correlation and standardized error responses are implemented.

The reviewed bootstrap, correlation middleware, and exception filter
do not establish a centralized structured logging system.

Do not claim that every request or exception is durably logged
without verifying an actual logging implementation.

## Related Documentation

- `docs/sources-and-provenance.md`
- `docs/domain-audit-provenance.md`
- `../docs/adr/003-use-postgresql-and-typeorm.md`
- `../docs/adr/004-sources-and-provenance-model.md`
