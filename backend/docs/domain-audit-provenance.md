# Domain Audit & Data Provenance - Design Note

## 1. Purpose

This feature introduces a dedicated domain audit trail for changes to
village and population data in Qaryati.

Domain audit records are stored separately from the existing identity
audit logs. The identity audit concerns user and permission operations,
while the domain audit records supported changes to village and population data.

The feature also documents how population data sources and conflicting
claims should be handled without silently overwriting evidence.

## 2. Scope

The current implementation records:

- Village creation (CREATE).
- Village updates (UPDATE).
- Population record creation (CREATE).

The implementation does not yet audit every domain operation.
In particular, adding village alternative names is outside the current
domain audit coverage.

## 3. Database Design

Table: `domain_audit_logs`

Fields:

- `id`: BIGINT primary key.
- `actor_user_id`: Required BIGINT foreign key to `users(id)`.
- `entity_type`: VILLAGE or POPULATION_RECORD.
- `entity_id`: BIGINT identifier of the affected record.
- `action`: CREATE or UPDATE.
- `changes`: JSONB containing selected domain fields.
- `created_at`: Timestamp of the audit event.

Indexes support lookup by entity and by actor.

The actor foreign key uses ON DELETE RESTRICT to preserve the
relationship between audit records and their responsible users.

This restriction also means that a user referenced by domain audit
records cannot be deleted until the referencing records are handled.
Any future user-deletion workflow must account for this constraint
without unintentionally discarding audit history.

The `entity_type` and `entity_id` fields form a logical reference to
the affected domain record. They do not use direct foreign keys to
the villages or population records tables.

PostgreSQL BIGINT identifiers are represented as strings in TypeScript
to avoid JavaScript integer precision loss.

## 4. Actor Attribution and Authentication

The supported write endpoints use the existing JWT authentication and
role-based authorization mechanisms.

The actor identifier is obtained from the authenticated JWT user
(`user.sub`) and passed to the domain service.

Clients do not supply the audit actor identifier as a trusted request
field.

The domain audit does not replace authentication or authorization.

## 5. Atomic Writes and Audit Recording

Supported domain writes use TypeORM transactions.

For village creation, the village and its audit record are saved in the
same transaction.

For village updates, the village is loaded using a pessimistic write
lock. The updated village and its audit record are saved in the same
transaction.

For population creation, the population record and its audit record
are saved in the same transaction.

If audit recording fails, the transaction should roll back the
associated domain write.

Unit tests exercise transaction-based service behavior and audit
failure handling.

A direct PostgreSQL transaction test was also performed against the
isolated `qaryati_audit_test` database. The test deliberately attempted
to insert an audit record referencing a nonexistent actor, causing a
foreign key violation. The transaction rolled back, and a subsequent
query confirmed that the village created within that transaction
had not been persisted.

This database test confirms PostgreSQL transaction rollback behavior
under the tested conditions. It does not independently prove rollback
through the complete NestJS service path when audit recording fails.

A dedicated database-backed NestJS integration test that forces audit
recording to fail remains future work.

## 6. Audit Change Payloads

Village CREATE records include selected village attributes, such as
names, governorate, coordinates, and location description.

Village UPDATE records include `before` and `after` snapshots of a
fixed set of village fields.

Population CREATE records include the village identifier, reference
year, population value, and source reference.

The current services construct these payloads explicitly rather than
serializing arbitrary request objects.

Passwords, access tokens, and refresh tokens are not included in the
current domain audit payloads.

The village update payload stores the selected before and after fields,
not only the individual fields that changed.

## 7. Population Data Provenance

Each population record stores:

- The village identifier.
- The reference year.
- The population value.
- A source reference.
- Creation and update timestamps.

The source reference identifies where a population claim came from.

A database uniqueness constraint covers:

`(village_id, reference_year, source_reference)`

The application rejects duplicate records with the same village, year,
and source, returning a conflict response.

Records for the same village and year may coexist when their source
references differ.

This preserves competing claims rather than silently replacing one
source with another.

## 8. Conflict Governance Policy

When two sources report different population values for the same
village and year:

1. Retain each source-backed record separately.
2. Do not automatically overwrite or delete either claim.
3. Preserve the source reference for each claim.
4. Flag the disagreement for human review in the operational workflow.
5. Compare source authority, publication date, methodology, geographic
   coverage, and other relevant evidence.
6. Document the reasoning before selecting a preferred value for
   downstream reporting.

Steps 4-6 describe the recommended governance process, not an
automated review or approval feature implemented by this change.

The current application does not automatically resolve conflicting
population sources or store a formal review decision.

## 9. Validation and Error Handling

The existing DTO validation and authorization conventions remain in
place.

Population creation checks that the referenced village exists.

Duplicate population records are rejected through an application-level
check and a database uniqueness constraint.

The database constraint also protects against concurrent duplicate
requests.

Expected errors include:

- 400: Invalid input.
- 401: Missing or invalid authentication.
- 403: Insufficient permissions.
- 404: Referenced village not found.
- 409: Duplicate population record.

## 10. Migration Strategy

The feature adds a chronological TypeORM migration:

`1761600000000-create-domain-audit-logs.ts`

The migration creates the domain audit table, its constraints, and
indexes without changing existing identity audit tables.

Existing migrations are not modified.

TypeORM schema synchronization remains disabled.

On October 25, 2026, the pending migrations were successfully
executed against a separate PostgreSQL test database named
`qaryati_audit_test`.

The resulting `domain_audit_logs` table was inspected to confirm its
columns, constraints, indexes, and foreign key relationship.

The migrations were not applied to the original `qaryati` database
during this verification.

At the time of testing, the original database had six applied
migrations and five pending migrations, including the new domain
audit migration.

Running the normal TypeORM migration command against the original
database would attempt to apply all pending migrations. Applying
them requires a separate, deliberate decision and coordination
with the team.

## 11. Verification

Verification was performed during development on October 25, 2026.

Completed checks:

- Backend build: passed.
- ESLint: passed.
- Unit tests: 189 passed across 22 suites.
- Village E2E tests: 78 passed.
- Domain audit E2E test: 1 passed.
- Combined E2E run: 79 passed across 2 suites.
- Git whitespace/error check (`git diff --check`): passed.
- TypeORM migrations: successfully executed on the isolated
  `qaryati_audit_test` database.
- Domain audit table: inspected in PostgreSQL after migration.
- Direct PostgreSQL transaction rollback test: passed.
- Direct PostgreSQL successful transaction and audit insertion
  test: passed.

The domain audit E2E test verifies village CREATE and UPDATE audit
records through the application, including actor attribution and
recorded change values.

The existing village E2E suite also passed after the audit changes,
providing regression coverage for the tested village endpoints.

Unit tests cover supported audit recording paths, audit failure
handling, and population duplicate behavior.

The direct PostgreSQL rollback test confirms that a failed audit
insert can