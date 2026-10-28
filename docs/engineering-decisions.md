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

The backend uses Jest for unit tests and database-backed
Supertest/Jest E2E tests.

The Sources E2E suite has passed 13 tests covering CRUD, access
control, invalid identifiers, pagination, search, sorting, validation,
and linked-source deletion protection.

Earlier development checks also passed TypeScript compilation,
backend build, and the existing unit and E2E suites.

A final full regression run is required after all changes are
complete; earlier passing results do not replace that final check.

Database migration testing uses the isolated
`qaryati_audit_test` database.

Migrations must not be applied to the original application database
without an explicit team decision.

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
