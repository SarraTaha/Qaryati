# ADR 003: Use PostgreSQL and TypeORM

## Status

Accepted

## Context

The project requires a relational database, ORM use, selected raw SQL, migrations, constraints, transactions, indexing, and performance analysis. The model contains strong relationships and auditable historical records.

## Decision

Use PostgreSQL with TypeORM, committed TypeORM migrations, and parameterized raw SQL for selected justified queries.

## Alternatives considered

- MySQL is capable but PostgreSQL offers strong relational and query-analysis capabilities for this domain.
- Prisma offers excellent tooling but TypeORM integrates directly with NestJS entities, repositories, transactions, and migrations.
- MongoDB does not satisfy the mandatory relational-database requirement.

## Consequences

- The team can express foreign keys, constraints, transactions, and indexes explicitly.
- Raw SQL and execution plans can support the required performance investigation.
- Schema synchronization must be disabled outside throwaway local development; all real schema changes require migrations.
