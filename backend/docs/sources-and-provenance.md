# Sources and Data Provenance

## Purpose

The Sources feature introduces a shared reference catalog for documenting
where village-related information originates.

A source reference provides traceability. It does not prove that the
information is correct, independently verified, or approved.

## Source Model

The `sources` table stores:

- `id`: BIGINT primary key, represented as a string in API responses.
- `title`: Required source title.
- `source_type`: Required source classification.
- `url`: Optional source URL.
- `reference`: Optional textual or bibliographic reference.
- `author_publisher`: Optional author or publisher.
- `publication_year`: Optional publication year.
- `created_at` and `updated_at`: Record timestamps.

At least one of `url` or `reference` must be provided.

Database constraints and DTO validation protect the required fields.
The migration creates indexes for source lookup.

## API

All routes use the `/api/v1` prefix and require JWT authentication.

| Method | Endpoint | Allowed roles |
| --- | --- | --- |
| GET | `/sources` | VIEWER, EDITOR, ADMIN |
| GET | `/sources/:id` | VIEWER, EDITOR, ADMIN |
| POST | `/sources` | EDITOR, ADMIN |
| PATCH | `/sources/:id` | EDITOR, ADMIN |
| DELETE | `/sources/:id` | ADMIN |

The list endpoint supports:

- `search`: Searches source titles, references, and publishers.
- `page`: Positive page number, default 1.
- `limit`: Results per page, default 10, maximum 100.
- `sortBy`: `title`, `sourceType`, or `createdAt`.
- `sortOrder`: `ASC` or `DESC`.

The response contains `items`, `page`, `limit`, `total`, and `totalPages`.

Source identifiers must be positive PostgreSQL BIGINT values.
Identifiers are transmitted as strings to avoid JavaScript precision loss.

## Provenance Relationships

The following tables support an optional `source_id` foreign key:

- `population_records`
- `village_histories`
- `village_historical_events`
- `village_cultural_heritage`
- `village_landmarks`

Existing records remain valid when `source_id` is NULL.

The original `sourceReference` fields remain in place wherever they
were already required. Linking a catalog source does not erase or
replace the original reference text.

These relationships provide traceability without automatically
verifying claims.

## Referential Integrity

Each new source foreign key uses `ON DELETE RESTRICT`.

A source referenced by a village-related record cannot be deleted
until those references are deliberately addressed.

The API returns HTTP 409 for a deletion blocked by a source
foreign-key relationship.

The restriction prevents accidental loss of provenance links.

## Audit Behavior

Source creation, updates, and deletion use the existing domain
audit infrastructure.

The authenticated user supplies the audit actor identity through
the server-side JWT context, not through a client-controlled field.

Source writes and their audit records execute in the same database
transaction.

Source updates and deletion use pessimistic write locking.

A failed deletion must not produce a successful DELETE audit event.

## Legacy Data and Verification Boundaries

This change does not backfill source links automatically.

Legacy source-reference text is preserved, and a NULL `source_id`
does not imply that a claim is invalid.

A populated `source_id` means only that the record is linked to a
catalog source. It does not mean that the source or claim has passed
verification.

No automated verification workflow, conflict-resolution engine,
approval process, or preferred-source selection is introduced.

## Migration and Testing

The chronological migration is:

`1761610000000-create-sources-and-provenance.ts`

It adds the source catalog and nullable provenance foreign keys
without editing earlier migrations.

Schema synchronization remains disabled.

The migration was exercised against the dedicated
`qaryati_audit_test` database, not the original application database.

Database-backed Sources E2E tests cover CRUD, role permissions,
invalid identifiers, pagination, search, sorting, validation, and
foreign-key deletion protection.

The existing domain audit documentation remains the reference for
the earlier village and population audit implementation.
