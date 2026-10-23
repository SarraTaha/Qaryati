# Architecture

## Architectural style

Qaryati uses a modular monolith. The system is deployed as one backend application and one frontend application, while backend capabilities are divided into cohesive domain modules.

```text
React frontend
      |
      | HTTPS / JSON
      v
NestJS REST API
      |
      +-- Authentication and authorization
      +-- Village identity and geography
      +-- Population and provenance
      +-- History, heritage, and landmarks
      +-- Economy and facilities
      +-- Verification and audit
      +-- Geocoding provider adapter
      |
      v
PostgreSQL
```

## Backend modules

```text
src/
|-- auth/
|-- users/
|-- villages/
|-- governorates/
|-- population/
|-- history/
|-- landmarks/
|-- heritage/
|-- economy/
|-- facilities/
|-- sources/
|-- verification/
|-- audit/
|-- integrations/
|   `-- geocoding/
|-- common/
|-- config/
`-- database/
```

Each business module may contain controllers, application services, entities, repositories, DTOs, mappers, and tests. Module internals should not be imported directly by unrelated modules; public services or explicit interfaces form module boundaries.

## Dependency direction

```text
Controller -> Application service -> Domain rules -> Repository interface
                                                -> Provider interface

Infrastructure repository -> TypeORM/PostgreSQL
Provider adapter          -> External geocoding API
```

- Controllers translate HTTP requests and responses.
- DTOs validate transport data.
- Application services coordinate use cases and transactions.
- Domain rules remain independent of HTTP and provider response formats.
- Repositories encapsulate database access.
- Adapters isolate infrastructure and external providers.

## Core engineering decisions

- REST resources are versioned below `/api/v1`.
- Persistence entities are never returned directly from controllers.
- Multi-step changes use explicit transaction boundaries.
- Important changes produce audit records in the same transaction when practical.
- Geocoding is accessed through a provider interface with timeout, failure handling, and caching policy.
- Configuration is validated during application startup.
- Every request receives or generates a correlation ID.
- Structured errors follow one documented format.

## Deployment view

```text
Browser
   |
   v
Frontend container
   |
   v
Backend container ----> External geocoding provider
   |
   v
PostgreSQL container
```

Redis is not part of the initial architecture. It may be introduced only when measurements justify distributed caching or rate-limit state.

## Quality attributes

## Implemented foundation status

The authentication and user-management foundation currently implements:

- Runtime lookup of the active user and current roles on every authenticated
  request. JWT role claims are not trusted as the current authorization state.
- Paginated user listing with search, role, and active-status filters.
- Per-route rate limits on registration and login, backed by in-memory state for
  the initial single-backend deployment.
- Transactional audit records for user status and role changes.
- Correlation IDs and a consistent HTTP error response containing status,
  message, path, timestamp, and correlation ID.
- Automatic migrations during Docker backend startup and frozen-lockfile image
  builds.

Rate-limit state is intentionally process-local while Qaryati runs as one
backend instance. A shared store such as Redis is planned only if the system is
scaled to multiple backend replicas. The remaining business modules shown in
the target architecture are planned work and are not yet implemented.

### Maintainability

Clear module ownership, TypeScript types, DTOs, migrations, automated tests, and ADRs keep changes understandable.

### Security

Argon2 password hashes, access and refresh tokens, role guards, validation, rate limits, CORS, security headers, secret management, and log redaction protect the system.

### Testability

Business logic is separated from controllers and infrastructure. Provider and repository boundaries can be mocked in unit tests, while integration and end-to-end tests use real application wiring.

### Performance

Pagination, deliberate indexes, query inspection, connection-pool configuration, and measured caching are used. Optimizations must be justified with k6 results and query evidence.

### Reliability

Transactions preserve consistency, migrations make schema evolution reproducible, and external failures degrade gracefully rather than crashing the API.
