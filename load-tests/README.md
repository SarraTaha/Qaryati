
# Qaryati — Performance Testing Guide

## 1. Purpose

This directory contains Grafana k6 tests for evaluating the Qaryati backend.

The tests cover:
- Village listing, search, and details.
- Authenticated village creation.
- HTTP response times and throughput.
- Application errors and HTTP 429 rate limiting.

Run these tests only against an isolated performance-test database. Never execute the write workload against production or shared development data.

Detailed measurements and investigation findings are recorded in `docs/performance-baseline.md`.

## 2. Test Environment

- Backend: NestJS
- Database: PostgreSQL 17
- Dedicated database: `qaryati_performance_test`
- Dataset: 5,000 tagged villages and 5,000 alternative names
- Load-testing tool: Grafana k6 via Docker
- Performance test user: `k6-editor@example.test`

The backend must be connected to `qaryati_performance_test`, not the default `qaryati` database.

The performance seed script contains safeguards restricting its use to the dedicated performance database.

## 3. Prerequisites

Start Docker Desktop.

Ensure PostgreSQL is running:

```powershell
docker compose up -d postgres
```

Configure the backend to connect to the isolated database, using the PostgreSQL host port configured for local access.

Set the test-only environment variables in the PowerShell session that starts the backend:

```powershell
$env:NODE_ENV = "test"
$env:DATABASE_HOST = "localhost"
$env:DATABASE_PORT = "5433"
$env:DATABASE_NAME = "qaryati_performance_test"
$env:THROTTLE_LIMIT = "10000"
$env:THROTTLE_TTL_MS = "60000"
```

The database name and port must match the actual local PostgreSQL setup.

Configure the database credentials securely without committing them to Git.


Apply migrations to the isolated performance database:

```powershell
pnpm --dir backend migration:run
```

Set the test-only editor password before seeding:

```powershell
$env:K6_SEED_PASSWORD = Read-Host "Performance seed password"
```

Never commit this password.

Seed the performance dataset:

```powershell
pnpm --dir backend performance:seed
```

Start the backend using the same isolated database configuration:

```powershell
pnpm --dir backend dev
```

The backend must use port 3000 and connect to `qaryati_performance_test`.

Before starting the local backend, stop any existing backend Docker container publishing port 3000.

Use the same test-only password as `K6_PASSWORD` when running the authenticated k6 workloads.


## 4. Run k6 Through Docker

The k6 container reaches the backend running on the host through:

`http://host.docker.internal:3000/api/v1`

In PowerShell, set the test credentials:

```powershell
$env:K6_EMAIL = "k6-editor@example.test"
$env:K6_PASSWORD = Read-Host "Performance test password"
```

### Read baseline

10 virtual users for 60 seconds:

```powershell
docker run --rm `
  -v "${PWD}:/work" `
  -w /work `
  -e K6_EMAIL="$env:K6_EMAIL" `
  -e K6_PASSWORD="$env:K6_PASSWORD" `
  grafana/k6:v2.3.0 run `
  -e BASE_URL=http://host.docker.internal:3000/api/v1 `
  -e VUS=10 `
  -e DURATION=60s `
  load-tests/villages-read.js
```

### Write baseline

3 virtual users for 30 seconds:

```powershell
docker run --rm `
  -v "${PWD}:/work" `
  -w /work `
  -e K6_EMAIL="$env:K6_EMAIL" `
  -e K6_PASSWORD="$env:K6_PASSWORD" `
  grafana/k6:v2.3.0 run `
  -e BASE_URL=http://host.docker.internal:3000/api/v1 `
  -e VUS=3 `
  -e DURATION=30s `
  -e RUN_ID=write-baseline `
  load-tests/villages-write.js
```

The write workload creates test records. Use a unique `RUN_ID` for each execution and clean up only records created by that run.

## 5. Metrics

Track these measurements:

| Metric | Meaning |
|---|---|
| `http_req_duration` | Request latency, including average and p95 |
| `http_reqs` | Request count and throughput |
| `http_req_failed` | HTTP failure rate according to k6 expected-status configuration |
| `genuine_error_rate` | Unexpected application responses excluding 429 |
| `rate_limit_rate` | Fraction of requests returning HTTP 429 |
| `checks` | Passed and failed response assertions |

For k6 Rate metrics exported to JSON, use the `value` property.

HTTP 429 responses are monitored separately and are not counted as genuine application errors.

## 6. Recorded Baseline Results

| Metric | Read | Write |
|---|---:|---:|
| Average latency | 33.23 ms | 49.26 ms |
| P95 latency | 54.61 ms | 65.15 ms |
| Throughput | 99.26 req/s | 5.46 req/s |
| Requests | 5,984 | 166 |
| Genuine errors | 0% | 0% |
| HTTP 429 | 0% | 0% |
| Checks passed | 100% | 100% |

The read run used 10 virtual users for 60 seconds. The write run used 3 virtual users for 30 seconds.

These are local test results, not production performance guarantees.

## 7. Database Investigation

The village search query uses leading-wildcard `ILIKE` matching and searches alternative names.

The following were investigated:

- PostgreSQL execution plans and statistics.
- JIT-related query overhead.
- Connection-pool behavior.
- An experimental GIN trigram index.

The trigram index showed faster execution when explicitly forced for one selective query, but normal query planning did not demonstrate a consistent benefit.

The experimental index was removed. No production migration was added for it.

The investigation and its limitations are documented in `docs/performance-baseline.md`.

## 8. Safety and Reproducibility

Before every test:

1. Confirm that the backend is connected to `qaryati_performance_test`.
2. Verify the intended test dataset and credentials.
3. Record the Git commit and workload settings.
4. Keep Docker Desktop and PostgreSQL running.
5. Avoid running read and write workloads simultaneously when comparing results.
6. Never commit passwords, `.env` secrets, or generated test data.
7. Never reset or delete non-performance data.

Raw k6 JSON results are stored locally in `load-tests/results/` and ignored by Git.

For meaningful before/after comparisons, use equivalent datasets, environments, VUs, durations, pacing, and test scripts.

## 9. Validation Before Release

Run the project's checks:

```powershell
pnpm lint
pnpm test
pnpm build
```

Apply migrations and run E2E tests against an isolated test database according to the backend test configuration.

Verify that the backend Docker image builds, its migrations execute successfully, and its health endpoint reports a healthy application.

Commit performance documentation and code changes on the designated feature branch before integration into `develop`.
