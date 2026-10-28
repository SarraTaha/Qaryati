# ADR 004: Sources and Provenance Model

## Status

Accepted

## Context

Qaryati stores historical, population, cultural heritage, and landmark
information about villages. These records may originate from books,
archives, websites, reports, or other references.

Previously, source information was stored primarily as text within
individual records. This preserves useful evidence but does not provide
a shared source catalog or explicit relationships between sources and
the records that cite them.

The system needs consistent source identification while preserving
existing data and avoiding unsupported claims of verification.

## Decision

Introduce a dedicated `sources` table with a BIGINT primary key,
required title and source type, optional URL, textual reference,
author/publisher, publication year, and timestamps.

Require at least one of URL or textual reference.

Add nullable `source_id` foreign keys to:

- `population_records`
- `village_histories`
- `village_historical_events`
- `village_cultural_heritage`
- `village_landmarks`

Use `ON DELETE RESTRICT` for these relationships to prevent deleting
sources that are still referenced.

Preserve existing source-reference text and allow legacy records to
remain unlinked.

Expose a versioned, JWT-protected Sources CRUD API with role-based
permissions, validated input, pagination, search, and controlled sorting.

Record source creation, updates, and deletion in the domain audit trail
within the same transaction as the source change.

Treat provenance and verification as separate concepts. Linking a
record to a source establishes traceability, not verified correctness.

Implement the schema through a new chronological TypeORM migration,
without modifying previously committed migrations.

## Alternatives considered

- Keep source information only as free text: simpler initially, but
  makes shared references and referential integrity difficult.
- Require every existing record to have a source ID immediately:
  would disrupt legacy records and require an unreviewed backfill.
- Automatically delete or detach references when deleting a source:
  risks losing evidence about where information originated.
- Treat a source link as verification: incorrectly implies that
  source existence establishes the truth of a claim.

## Consequences

- Sources can be managed centrally and linked to multiple records.
- Existing source-reference text remains available.
- Legacy records remain valid without a source link.
- Referenced sources cannot be deleted until dependencies are handled.
- Source changes are attributable through domain audit records.
- The system does not automatically verify sources, resolve conflicting
  claims, or select preferred evidence.
- Future verification work can build on the source relationships
  without changing their meaning.
- Schema changes remain explicit and reviewable through migrations.
