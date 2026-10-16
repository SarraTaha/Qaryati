# Qaryati

Qaryati is a full-stack knowledge platform for organizing reliable, structured, and traceable information about Palestinian villages. The project is developed for the Advanced Software Engineering course, Fall 2026.

The platform treats every village as a rich domain entity rather than a single text record. It covers identity and names, geography, population history, historical events, heritage, landmarks, agriculture, local economy, facilities, data sources, verification, and audit history.

## Technology stack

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
| Afnan Issam Farouq Ratroot | [@afnan123439](https://github.com/afnan123439) |

## Initial delivery roadmap

1. Requirements, architecture, ERD, ADRs, and repository rules.
2. NestJS, React, PostgreSQL, Docker, validation, logging, and CI.
3. Authentication, users, roles, and authorization.
4. Village identity, names, geography, search, filtering, sorting, and pagination.
5. Population, sources, history, heritage, landmarks, economy, and facilities.
6. Verification workflow, audit history, and external geocoding.
7. Automated tests, performance analysis, optimization, and final documentation.

## Status

Project foundation in progress. Application setup begins after the foundation Pull Request is reviewed and approved.
