# API Conventions

## Purpose

This document describes API conventions currently implemented in the
Qaryati backend. Endpoint-specific behavior may vary by module.

## Versioning and Documentation

The global API prefix is configured using `API_PREFIX` and
`API_VERSION`.

The default API base path is `/api/v1`.

Swagger documentation is exposed at `/api/docs` with the default
configuration and includes Bearer authentication support.

## Authentication

| Method | Endpoint | Success status |
| --- | --- | --- |
| POST | `/api/v1/auth/register` | 201 |
| POST | `/api/v1/auth/login` | 200 |
| POST | `/api/v1/auth/refresh` | 200 |
| POST | `/api/v1/auth/logout` | 204 |
| GET | `/api/v1/auth/me` | 200 |

Registration creates a VIEWER account.

Login and registration issue an access token and a refresh token.

Protected endpoints require a valid Bearer access token.

The `/auth/me` endpoint uses `JwtAuthGuard`.

Registration and login each declare a limit of 10 requests per
60 seconds using NestJS throttling.

## Refresh Token Rotation

Refresh tokens are generated using cryptographically secure random bytes.

The database stores a hash of each refresh token, not its raw value.

A refresh request rejects missing, revoked, expired, or inactive-user
tokens with HTTP 401.

Successful refresh revokes the old token, creates a replacement,
and records the replacement token relationship.

The rotation occurs inside a database transaction.

Logout revokes a matching active refresh token.
## Authorization

The Sources API uses role-based access control:

- VIEWER: Read sources.
- EDITOR: Read, create, and update sources.
- ADMIN: Read, create, update, and delete sources.

Authentication and authorization are enforced by server-side guards.

## Pagination, Search, and Sorting

The Sources list endpoint is:

`GET /api/v1/sources`

Supported query parameters:

| Parameter | Behavior |
| --- | --- |
| `page` | Positive integer; default 1 |
| `limit` | Integer from 1 to 100; default 10 |
| `search` | Searches title, reference, and publisher; max 150 characters |
| `sortBy` | `title`, `sourceType`, or `createdAt` |
| `sortOrder` | `ASC` or `DESC` |

The list response includes:

- `items`: Current page of sources.
- `page`: Current page number.
- `limit`: Requested page size.
- `total`: Total matching records.
- `totalPages`: Number of pages.

These conventions describe the Sources endpoint; they are not a
claim that every existing list endpoint has identical behavior.

## Identifiers and Input Validation

PostgreSQL BIGINT identifiers are represented as strings in JSON
responses to avoid JavaScript integer precision loss.

Source route identifiers must be positive BIGINT values.

Global DTO validation rejects unexpected properties and validates
declared fields.

Query sorting fields are restricted to an explicit allowlist.
## HTTP Status Codes

Common responses include:

- 200 OK: Successful reads, login, refresh, and updates.
- 201 Created: Successful resource creation.
- 204 No Content: Successful source deletion or logout.
- 400 Bad Request: Invalid input, identifiers, or query parameters.
- 401 Unauthorized: Missing or invalid authentication.
- 403 Forbidden: Authenticated user lacks permission.
- 404 Not Found: Requested resource does not exist.
- 409 Conflict: Duplicate data or a restricted source deletion.
- 500 Internal Server Error: Unexpected server failure.

## Error Response Format

The global HTTP exception filter returns a JSON object containing:

- `statusCode`: HTTP status code.
- `message`: Error description or validation messages.
- `error`: HTTP error name.
- `path`: Requested URL.
- `timestamp`: ISO 8601 timestamp.
- `correlationId`: Request correlation identifier.

Known NestJS HTTP exceptions retain their status codes.

Unexpected exceptions return HTTP 500 with the generic message
`Internal server error`.

## Correlation IDs

Clients may supply an `x-correlation-id` request header.

If the header is absent or empty, the server generates a UUID.

The response includes the `x-correlation-id` header, and error
responses include the correlation identifier in their JSON body.

The current implementation does not validate the format or length
of a client-provided correlation ID.

## Provenance

A source link establishes traceability, not verification.

Source relationships are optional for legacy records, and existing
source-reference text remains preserved.

Sources referenced by other records cannot be deleted because their
foreign keys use `ON DELETE RESTRICT`.

See `backend/docs/sources-and-provenance.md` for details.
