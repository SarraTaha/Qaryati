# Qaryati — Deployment and Operations Guide

## Overview

Qaryati runs as a Docker Compose stack containing three services:

- `postgres`: PostgreSQL 17 database.
- `backend`: NestJS REST API.
- `frontend`: React application served through its container.

This guide documents the existing Docker Compose setup for local development and demonstration. It does not claim that the stack is production-hardened.

## Prerequisites

- Docker Desktop with Docker Engine running.
- Docker Compose.
- A local copy of the Qaryati repository.

## Environment Configuration

From the repository root, create the environment file:

```powershell
Copy-Item .env.example .env
```

Set secure values for `POSTGRES_PASSWORD` and `JWT_ACCESS_SECRET` before starting the stack.

The JWT access secret must contain at least 32 characters.

Do not commit `.env` files, database passwords, JWT secrets or access tokens to Git.

Optional settings include:

- `POSTGRES_PORT` (default: 5432)
- `BACKEND_PORT` (default: 3000)
- `FRONTEND_PORT` (default: 5173)
- `FRONTEND_ORIGIN` (default: `http://localhost:5173`)
- `THROTTLE_LIMIT` (default: 100)
- `THROTTLE_TTL_MS` (default: 60000)

The higher rate limit used during isolated load testing is not the normal deployment default.

## Start the Stack

Run from the repository root:

```powershell
docker compose up --build -d
```

Docker Compose waits for PostgreSQL to pass its health check before starting the backend.

The backend container's entrypoint is configured to apply pending TypeORM migrations before starting the API.

## Verify Services

Check container status:

```powershell
docker compose ps
```

Check the backend health endpoint:

```powershell
Invoke-WebRequest http://localhost:3000/api/v1/health
```

Check the following URLs:

- Frontend: `http://localhost:5173`
- Backend health: `http://localhost:3000/api/v1/health`
- Swagger: `http://localhost:3000/api/docs`

The ports may differ if overridden through environment variables.

Inspect logs if a service fails:

```powershell
docker compose logs --tail=100 backend
docker compose logs --tail=100 postgres
```

## Stop and Restart

Stop running services while preserving the database volume:

```powershell
docker compose stop
```

Restart existing services:

```powershell
docker compose start
```

Stop and remove containers while preserving volumes:

```powershell
docker compose down
```

**Never use `docker compose down -v` when database data must be preserved.** That command can delete the PostgreSQL volume.

## Database Persistence and Recovery

PostgreSQL data is stored in the named Docker volume `postgres-data`.

The volume normally survives stopping and removing containers without the `-v` flag.

Persistent volumes are not a substitute for tested database backups. Backups and restore procedures must be established before using the stack for important data.

## Performance Testing

Performance testing uses an isolated database and Grafana k6 scripts from `load-tests/`.

Do not execute write-heavy load tests against the main application database or a shared production database.

Results and methodology are documented in:

- [Performance Baseline](performance-baseline.md)
- [Performance Optimization Report](performance-report.md)
- [Village Search Optimization ADR](adr/007-optimize-village-search-pagination.md)

## Security and Production Limitations

The current Compose setup is appropriate for local development and demonstration. Before public production deployment, the team should address:

- HTTPS and reverse-proxy configuration.
- Restricting public access to PostgreSQL.
- Secure secret management and credential rotation.
- Database backup and restore verification.
- Logging, monitoring and operational alerting.
- Appropriate network access restrictions and production configuration.

These production controls are recommendations, not claims about functionality already implemented.
