# Qaryati

Qaryati is a full-stack knowledge platform for organizing reliable, structured, and traceable information about Palestinian villages. The project is developed for the Advanced Software Engineering course, Fall 2026.

The platform treats every village as a rich domain entity rather than a single text record. It covers identity and names, geography, population history, historical events, heritage, landmarks, agriculture, local economy, facilities, data sources, verification, and audit history.

## Technology stack

This section describes the technologies used in Qaryati. The project includes a NestJS backend, PostgreSQL database, TypeORM migrations, authentication and authorization, a React frontend, Docker infrastructure, and automated tests.

Village-domain modules, external geocoding integration, verification workflows, and performance-testing functionality have also been developed. 

### Backend

- Node.js and TypeScript
- NestJS
- PostgreSQL
- TypeORM and TypeORM migrations
- JWT access and refresh tokens
- Swagger/OpenAPI and API Dog
- Jest, Supertest, and Testcontainers
- k6 load testing

### Frontend

- React and TypeScript
- Vite
- Material UI
- TanStack Query
- React Hook Form and Zod
- Leaflet and OpenStreetMap

### Infrastructure

- Docker and Docker Compose
- GitHub Actions
- OpenStreetMap Nominatim geocoding integration

## Architecture

Qaryati uses a modular monolith. The backend is deployed as one application, while domain modules retain clear responsibilities and controlled dependencies. External provider details are isolated behind internal interfaces.

```text
Qaryati/
|-- backend/
|-- frontend/
|-- load-tests/
|-- docs/
|   |-- adr/
|   `-- database/
|-- docker-compose.yml
`-- README.md
```

See [Architecture](docs/architecture.md), [Requirements](docs/requirements.md), and [Git Workflow](docs/git-workflow.md).

See [Security](docs/security.md) for the implemented controls and known limitations.

## Local development

### Prerequisites

- Node.js 22 or newer (Node.js 24 is used by Docker and CI and is recommended for reproducibility)
- pnpm
- Docker Desktop with the Docker Engine running

### Start the complete stack with Docker

```powershell
Copy-Item .env.example .env
docker compose up --build
```

Replace the placeholder database password and JWT secret in the root `.env`
before starting the stack. The JWT secret must contain at least 32 characters.
The `.env` file is local-only and must never be committed.

The backend container waits for PostgreSQL, applies every pending TypeORM
migration, and then starts the API. This makes a clean Docker volume ready
without running a separate migration command. Dependency installation inside
the images uses the committed `pnpm-lock.yaml` with frozen-lockfile mode.

After the stack starts:

- Frontend: `http://localhost:5173`
- Health check: `http://localhost:3000/api/v1/health`
- Swagger API documentation: `http://localhost:3000/api/docs`

The administrator user listing is paginated. It accepts `page` and `limit`,
plus optional `search`, `role`, and `isActive` query parameters. Example:

```text
GET /api/v1/users?page=1&limit=20&search=afnan&role=VIEWER&isActive=true
```

### Start the database and backend

```powershell
pnpm install
docker compose up -d postgres
Copy-Item backend/.env.example backend/.env
pnpm --filter @qaryati/backend migration:run
pnpm --filter @qaryati/backend dev
```

The migration command creates the database schema and records the applied
version. It is safe to run again because TypeORM only applies migrations that
have not already been recorded.

After the backend starts:

- Health check: `http://localhost:3000/api/v1/health`
- Swagger API documentation: `http://localhost:3000/api/docs`

### Authentication API

| Method | Endpoint | Purpose | Access |
|---|---|---|---|
| `POST` | `/api/v1/auth/register` | Create a `VIEWER` account and session | Public |
| `POST` | `/api/v1/auth/login` | Exchange credentials for access and refresh tokens | Public |
| `POST` | `/api/v1/auth/refresh` | Rotate a valid refresh token | Public with refresh token |
| `POST` | `/api/v1/auth/logout` | Revoke a refresh token | Public with refresh token |
| `GET` | `/api/v1/auth/me` | Return the current user profile | Bearer access token |
| `GET` | `/api/v1/users` | List users | `ADMIN` |
| `PATCH` | `/api/v1/users/:id/status` | Activate or deactivate a user | `ADMIN` |
| `PUT` | `/api/v1/users/:id/roles/:role` | Assign a role | `ADMIN` |
| `DELETE` | `/api/v1/users/:id/roles/:role` | Remove a role | `ADMIN` |

Passwords are hashed with Argon2id. Refresh tokens are random opaque values;
only their SHA-256 hashes are stored. Access tokens are short-lived JWTs and
refresh tokens rotate after every successful refresh. Send an access token as
`Authorization: Bearer <access-token>` when calling protected endpoints.

Useful database commands:

```bash
pnpm --filter @qaryati/backend migration:show
pnpm --filter @qaryati/backend migration:revert
docker compose stop postgres
```

`migration:revert` removes the latest migration and should only be used for
local development. Never use it against shared or production data without an
explicit recovery plan.

### Village API — Breaking Response Change

**Breaking change:** `GET /api/v1/villages` previously returned a JSON array. It now returns a paginated object.

**Previous response:**

```json
[
  { "id": "1", "nameAr": "بيت أمر" }
]
```

**New response:**

```json
{
  "items": [
    { "id": "1", "nameAr": "بيت أمر" }
  ],
  "page": 1,
  "limit": 10,
  "total": 1,
  "totalPages": 1
}
```

**Query parameters:**
- `search`: Arabic, English, and alternative village names.
- `governorateId`: Filter by governorate.
- `page`: Default `1`.
- `limit`: Default `10`, maximum `100`.
- `sortBy`: `nameAr`, `nameEn`, or `createdAt`.
- `sortOrder`: `ASC` or `DESC`.

**Migration note:** Clients must use `response.items` instead of treating the response as an array. With Axios, use `response.data.items`.

Authentication is still required.

## Performance Testing and Optimization

Qaryati uses Grafana k6 to evaluate read-heavy and authenticated write workloads against an isolated PostgreSQL performance database.

The performance investigation covered HTTP rate limiting, PostgreSQL execution plans, JIT compilation, indexing strategies, connection-pool behavior, and village search pagination.

The current village-search optimization combines a two-branch UNION query with PostgreSQL pg_trgm GIN indexes introduced through an additive TypeORM migration. The MATERIALIZED CTE is retained to support pagination and exact total-count calculation.

A controlled benchmark using 50,000 villages and 50,000 alternative names included five baseline and five optimized k6 runs. Median average latency decreased by 80.6% for selective search, 80.7% for medium-selectivity search, and 47.9% overall under the tested workload.

Both HTTP benchmark configurations used equivalent trigram indexes. The measured improvements therefore reflect query restructuring in an indexed environment rather than the isolated effect of index creation.

All ten benchmark runs passed their configured thresholds without recorded HTTP failures, genuine application errors, or HTTP 429 responses. The overall median P95 no-regression criterion was satisfied, although overlapping run ranges do not establish a reliable P95 improvement.

Listing and detail latency regressions, runtime variability, and unmeasured index maintenance costs remain documented limitations. The optimization is recommended for retention, subject to final team and release review.

All ten benchmark summaries are retained under `load-tests/results/trigram-search/`. See the performance report and ADR 007 for the full methodology, results, and limitations.

Performance documentation:

- [Performance Baseline](docs/performance-baseline.md)
- [Performance Optimization Report](docs/performance-report.md)
- [ADR 007 — Optimize Village Search and Pagination](docs/adr/007-optimize-village-search-pagination.md)


## Deployment and Operations

Qaryati provides a Docker Compose setup for running PostgreSQL, the NestJS backend, and the React frontend locally.

The deployment guide documents environment configuration, startup, health checks, logs, database persistence, and security considerations.

See [Deployment and Operations Guide](docs/deployment.md) for instructions.

The current setup is intended for local development and demonstration; public production deployment requires additional security and operational controls.

## Team workflow

- `main` contains stable, submission-ready code.
- `develop` is the integration branch.
- Work starts from a GitHub Issue and a focused branch.
- Every change reaches `develop` through a reviewed Pull Request.
- Direct pushes to `main` and `develop` are not allowed.

Branch examples:

```text
feature/12-population-history
fix/24-population-year-validation
docs/5-initial-architecture
test/31-authentication-e2e
perf/42-village-search-index
```

Commit examples:

```text
feat: add village creation endpoint
fix: reject future population years
test: add authentication e2e tests
docs: document modular architecture
chore: configure Docker Compose
perf: add village search index
```

## Team

| Member | GitHub account |
|---|---|
| Sarra Taha | [@SarraTaha](https://github.com/SarraTaha) |
| Marah | [@Marah30](https://github.com/Marah30) |
| Shireen Fathi | [@s12323530-source](https://github.com/s12323530-source) |
| Afnan  | [@afnan123439](https://github.com/afnan123439) |

## Initial delivery roadmap

1. Requirements, architecture, ERD, ADRs, and repository rules.
2. NestJS, React, PostgreSQL, Docker, validation, logging, and CI.
3. Authentication, users, roles, and authorization.
4. Village identity, names, geography, search, filtering, sorting, and pagination.
5. Population, sources, history, heritage, landmarks, economy, and facilities.
6. Verification workflow, audit history, and external geocoding.
7. Automated tests, performance analysis, optimization, and final documentation.

## Status

The project includes the full-stack foundation, PostgreSQL migrations, authentication and role-based authorization, village-domain modules, external geocoding integration, verification workflows, and automated testing.

Performance baselines, configurable rate limiting, and the two-branch UNION village-search optimization with an additive pg_trgm GIN index migration (ADR 007) have been implemented, benchmarked, and functionally verified.

Full authenticated write-load testing has been completed successfully using 3-VU and 10-VU workloads, with zero HTTP failures and zero rate-limit errors.

Local repository-level verification has passed, including backend and frontend builds, lint checks, TypeScript compilation, 247 unit tests, and 200 E2E tests.

Independent local SQL execution-plan verification has also been completed through 60 measurements on PostgreSQL 17.

Clean Docker deployment, database migrations, health checks, and rate limiting have been verified. Docker-specific functional verification covering authentication, role-based authorization, village creation, and Arabic and English village search has also been completed successfully. The academic release v1.0.0 was published after the approved main integration (PR #28). See `docs/release-verification.md` for release evidence and limitations.

Detailed results and verification evidence are available in the performance report and deployment guide.

## Release Verification

[Final Release Verification Report](docs/release-verification.md)

## First ADMIN Account Bootstrap
See [Deployment Guide](docs/deployment.md#first-admin-account-bootstrap) for secure administrator setup. No default credentials are provided.
