
# Village Geographic Relationships — Design Note

## 1. Purpose

This feature adds structured geographic and administrative relationships
to villages in Qaryati.

It supports relationships with:
- Another village already registered in Qaryati.
- A named locality, city, municipality, or local council that does not
  have its own village record.

The feature extends the existing village functionality without
replacing or modifying it.

## 2. Relationship Types

Two relationship types are supported:

### NEARBY

Represents a nearby village, city, or locality.

Example:
- Village: Dura
- Relationship type: NEARBY
- Related place: Hebron

NEARBY relationships are directional in storage. Creating a relationship
from village A to village B does not automatically create the reverse
relationship from B to A.

### ADMINISTERED_BY

Represents an administrative relationship, such as association with a
municipality or local council.

Example:
- Village: Example Village
- Relationship type: ADMINISTERED_BY
- Related place: Example Local Council

The current schema permits either an existing related village ID or a
named place for both relationship types. It does not enforce different
target types for NEARBY and ADMINISTERED_BY.

## 3. Database Design

Table: `village_geographic_relationships`

Fields:
- `id`: BIGINT primary key.
- `village_id`: Required BIGINT foreign key to `villages`.
- `related_village_id`: Optional BIGINT foreign key to `villages`.
- `related_place_name`: Optional text field.
- `relationship_type`: Required relationship type.
- `created_at`: Creation timestamp.

PostgreSQL BIGINT identifiers are represented as strings in TypeScript
and API responses to avoid JavaScript integer precision loss.

### Target Validation

Every relationship must have exactly one target:
- `related_village_id`, or
- `related_place_name`.

Providing both or neither is rejected.

Self-references using the same village ID are rejected.

The database also includes constraints to protect data integrity.

### Referential Integrity and Delete Behavior

The foreign keys use `ON DELETE RESTRICT`.

This prevents deleting a referenced village while geographic
relationship records still depend on it.

### Uniqueness

Database indexes prevent duplicate relationships for the same source
village, target, and relationship type.

Named-place uniqueness is case-insensitive and ignores surrounding
whitespace.

The table includes indexes supporting lookup and relationship queries.

## 4. REST API

### POST /api/v1/villages/:villageId/relationships

Creates a geographic relationship.

Requires authentication and either ADMIN or EDITOR permission.

Example request:

```json
{
  "relationshipType": "NEARBY",
  "relatedPlaceName": "Hebron"
}
```

Example using another registered village:

```json
{
  "relationshipType": "NEARBY",
  "relatedVillageId": "2"
}
```

### GET /api/v1/villages/:villageId/relationships

Returns the relationships of a village.

Requires authentication and permits ADMIN, EDITOR, and VIEWER roles.

Results are ordered by relationship type and relationship ID.

## 5. Runtime Raw SQL Decision

The retrieval endpoint uses a native PostgreSQL query through
TypeORM's entity manager.

Example:

```sql
SELECT
  id,
  village_id,
  related_village_id,
  related_place_name,
  relationship_type,
  created_at
FROM village_geographic_relationships
WHERE village_id = $1
ORDER BY relationship_type ASC, id ASC;
```

### Why Raw SQL?

This operation retrieves a focused set of relationship fields
without requiring full Village entities or additional joins.

Native SQL makes the read operation explicit and demonstrates
controlled PostgreSQL access alongside the existing TypeORM
repository pattern.

All user-provided values are passed as query parameters, not
interpolated into SQL text.

The `$1` placeholder is bound to the validated village ID.

This approach prevents SQL injection through that parameter.

Other existing village search queries remain unchanged.

## 6. Authentication, Validation, and Errors

Existing JWT authentication, RolesGuard, and PositiveBigIntPipe
conventions are reused.

DTO validation uses class-validator.

Expected responses include:
- 201: Relationship created.
- 200: Relationships retrieved.
- 400: Invalid input.
- 401: Missing or invalid authentication.
- 403: Insufficient permissions.
- 404: Referenced village not found.
- 409: Duplicate relationship.

Unknown properties, including `sourceReference`, are rejected rather
than accepted without being persisted.

## 7. Migration Strategy

The feature uses a new chronological TypeORM migration:

`1761500000000-create-village-geographic-relationships.ts`

Existing migrations were not modified.

TypeORM schema synchronization remains disabled.

The new migration was applied successfully to an existing local
PostgreSQL development database.

## 8. Verification Results

Verification completed on October 24, 2026.

- Backend build: passed.
- Feature ESLint: passed.
- Unit tests: 181 passed across 21 suites.
- Database-backed E2E tests: 157 passed across 7 suites.
- New feature-specific tests: 20 unit and 29 E2E passed.
- Total backend tests: 338 passed.
- Git whitespace check: passed.

The E2E tests cover creation, retrieval, validation, duplicate
handling, authentication, role permissions, and error responses.

The tests also verify that relationship records can be retrieved
through the application using the native SQL implementation.

## 9. Scope and Limitations

This implementation does not include:
- Automatic reciprocal nearby relationships.
- Geospatial distance calculations or PostGIS.
- A complete municipal administration model.
- A frontend interface.
- A separate source/provenance field for relationship records.

Future changes to administrative entities or provenance should use
new migrations rather than editing already-executed migrations.
