
# Qaryati — Performance Testing Guide

## 1. Purpose

This directory contains Grafana k6 tests for evaluating the Qaryati backend.

The tests cover:
- Village listing, search, and details.
- Authenticated village creation and update.
- HTTP response times and throughput.
- Application errors and HTTP 429 rate limiting.

Run these tests only against an isolated performance-test database. Never execute the write workload against production or shared development data.

Historical baseline measurements are recorded in `docs/performance-baseline.md`. The latest optimization results, methodology, and limitations are documented in `docs/performance-report.md`.

## 2. Test Environment

- Backend: NestJS
- Database: PostgreSQL 17
- Dedicated database: `qaryati_performance_test`
- Historical baseline dataset: 5,000 tagged villages and 5,000 alternative names
- Latest optimization benchmark dataset: 50,000 villages and 50,000 alternative names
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

## 6. Historical Baseline Results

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
These results represent the historical 5,000-village baseline. The latest 50,000-village read benchmarks are documented in Section 11 of `docs/performance-report.md`.

The current authenticated write workload includes both creation and update operations. The official 3-VU and 10-VU authenticated write-load benchmarks were completed on November 25, 2026. Results and retained evidence are documented in Section 10.


## 7. Database Investigation

The village search query uses leading-wildcard `ILIKE` matching across canonical and alternative village names.

The following were investigated:

- PostgreSQL execution plans and statistics.
- JIT-related query overhead.
- Connection-pool behavior.
- GIN trigram indexing.
- MATERIALIZED CTE pagination and exact total counts.
- Two-branch UNION query restructuring.

The earlier experimental trigram index was removed after the initial 5,000-village investigation did not demonstrate a consistent benefit.

Subsequent controlled benchmarks using 50,000 villages and 50,000 alternative names demonstrated substantial selective and medium-selectivity search improvements with the two-branch UNION query in an indexed environment.

The current implementation retains the MATERIALIZED CTE and introduces three GIN trigram indexes through the additive migration `1761640000000-add-village-trigram-indexes.ts`.

Both configurations in the latest HTTP benchmark used equivalent trigram indexes. Therefore, the measured HTTP improvements reflect query restructuring rather than the isolated effect of index creation.

The optimization is recommended for retention, subject to final team and release review.

See `docs/performance-baseline.md` for historical findings, `docs/performance-report.md` for the latest benchmark evidence, and `docs/adr/007-optimize-village-search-pagination.md` for the architectural decision and its limitations.


## 8. Safety and Reproducibility

Before every test:

1. Confirm that the backend is connected to `qaryati_performance_test`.
2. Verify the intended test dataset and credentials.
3. Record the Git commit and workload settings.
4. Keep Docker Desktop and PostgreSQL running.
5. Avoid running read and write workloads simultaneously when comparing results.
6. Never commit passwords, `.env` secrets, or generated test data.
7. Never reset or delete non-performance data.

Raw k6 JSON results are stored under `load-tests/results/` and are ignored by Git by default.

As an explicit exception, all ten measured summaries from the controlled 50,000-village optimization benchmark are tracked in the repository under `load-tests/results/trigram-search/` to preserve the benchmark evidence, including unfavorable results.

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



## Authenticated Write-Load Verification (Student 2)

### Objective

Evaluate authenticated village creation and update performance
using the existing EDITOR workflow, while preserving the village
search optimization and benchmark evidence from Student 1.

### Controlled Test Configuration

The official write-load benchmarks will use an isolated
PostgreSQL 17 performance database named
`qaryati_performance_test`.

The target baseline dataset is:

- 50,000 villages.
- 50,000 village alternative names.
- Existing village search trigram indexes enabled.
- A dedicated performance-test account with the EDITOR role.

The following workloads are planned:

| Configuration | VUs | Duration | Sleep | Graceful Stop |
|---|---:|---:|---:|---:|
| Write Load A | 3 | 60s | 0.5s | 10s |
| Write Load B | 10 | 60s | 0.5s | 10s |

Each iteration creates a village and updates its `nameOrigin`
field using authenticated API requests.

The update workload does not modify indexed village names.
Therefore, it does not measure the cost of updating trigram-indexed
name fields.

The performance environment will use relaxed rate limiting:

- `THROTTLE_TTL_MS=60000`
- `THROTTLE_LIMIT=10000`

Normal rate-limiting behavior will be verified separately
during clean deployment verification.

### Predefined Acceptance Thresholds

The following thresholds are defined before executing the
official write-load benchmarks.

| Metric | Acceptance Threshold |
|---|---|
| Overall average HTTP request duration | < 750 ms |
| Overall P95 HTTP request duration | < 1500 ms |
| Create average request duration | < 750 ms |
| Create P95 request duration | < 1500 ms |
| Update average request duration | < 750 ms |
| Update P95 request duration | < 1500 ms |
| Checks success rate | 100% |
| Genuine application error rate | 0% |
| HTTP rate-limit response rate (429) | 0% |
| HTTP request failure rate | 0% |
| Successful creates | > 0 |
| Successful updates | > 0 |

The existing overall latency limits are retained and applied
separately to the create and update endpoints.

Successful create and update counts must also be reconciled
with the database records after each official run.

These thresholds must not be relaxed after observing benchmark
results merely to obtain a passing outcome.

### Metric Interpretation

The write-load script reports:

- Overall average and P95 HTTP request duration.
- Create average and P95 request duration.
- Update average and P95 request duration.
- HTTP request throughput (requests per second).
- HTTP request failure rate.
- Genuine application error rate.
- HTTP 429 response rate.
- Successful create count.
- Successful update count.
- Check success rate.
- Individual threshold outcomes.

HTTP 429 responses are tracked separately from genuine
application errors.

The shared k6 response callback treats HTTP 429 as an expected
HTTP status. Consequently, the built-in `http_req_failed`
metric does not include HTTP 429 responses.

However, any HTTP 429 response causes the dedicated rate-limit
threshold to fail during an official write-load benchmark.

Genuine application errors include unexpected non-429
responses and responses that fail the expected data validation.

The overall HTTP request metrics include the authentication
request performed during setup. Endpoint-specific latency
metrics isolate village creation and update requests.

### Run Identification

Every execution requires an explicit `RUN_ID`.

Run identifiers must use 1-40 letters, digits, underscores,
or hyphens.

Example identifiers:

- `write-3vu-20261125-001`
- `write-10vu-20261125-001`

A new identifier must be assigned to every execution,
including smoke tests and repeated benchmark attempts.

Village names include the run identifier, virtual user ID,
and scenario iteration number.

Created villages are marked with:

`K6_PERF_WRITE:<RUN_ID>`

Before execution, verify that no existing village records
use the selected run marker.

### Safe Cleanup

A dedicated cleanup script is provided at:

`backend/scripts/cleanup-performance-write.ts`

It is exposed through the backend package command:

`performance:cleanup`

The cleanup script is designed to:

- Require a valid `RUN_ID`.
- Verify the configured and connected database names.
- Match the exact run marker.
- Default to dry-run mode.
- Inspect dependent records.
- Restrict audit cleanup to the designated test account.
- Require `--apply` and a matching `CONFIRM_CLEANUP`
  before deletion.
- Perform deletion inside a database transaction.
- Verify that baseline dataset counts remain unchanged.

Cleanup must only be performed after the workload has stopped
and the isolated performance database connection has been verified.

The existing dataset reset command must not be used as
per-run cleanup because it also removes the baseline
performance dataset.

Database isolation, dry-run behavior, and actual cleanup
results must be verified before relying on this procedure.

### Evidence Retention and Repeat Policy

Official benchmark summaries will be retained under:

`load-tests/results/write-load/`

Each execution must have a unique result filename associated
with its `RUN_ID`.

Failed benchmark attempts must be retained rather than
overwritten or discarded.

A failed run must be investigated and documented before
repeating the benchmark with a new `RUN_ID`.

The environment, dataset, workload configuration, and
acceptance thresholds must remain controlled.

Any necessary configuration changes must be documented
together with their justification.

### Historical Comparison Limitations

The earlier create-only benchmark differs from the current
authenticated create-and-update workload in operation mix,
duration, and potentially environment and dataset size.

Its results must not be treated as a directly comparable
baseline without explaining these differences.

### Verification Status

Official authenticated write-load benchmarks were completed on November 25, 2026, against the isolated PostgreSQL 17 performance database.

The dataset contained 50,000 baseline villages and 50,000 alternative names. Both workloads used the authenticated EDITOR account and completed without interrupted iterations.

#### Benchmark Results

| Metric | 3 VUs | 10 VUs |
|---|---:|---:|
| Duration | 60s | 60s |
| Successful creates | 321 | 1,057 |
| Successful updates | 321 | 1,057 |
| HTTP requests | 643 | 2,115 |
| HTTP throughput | 10.58 req/s | 34.82 req/s |
| Overall average latency | 32.08 ms | 34.06 ms |
| Overall P95 latency | 50.53 ms | 65.74 ms |
| Create average latency | 33.53 ms | 34.37 ms |
| Create P95 latency | 48.79 ms | 64.32 ms |
| Update average latency | 29.95 ms | 33.55 ms |
| Update P95 latency | 48.87 ms | 66.46 ms |
| Genuine application error rate | 0% | 0% |
| HTTP 429 rate | 0% | 0% |
| Check success rate | 100% | 100% |
| HTTP request failure rate | 0% | 0% |

All configured thresholds passed in both official runs, including the overall and endpoint-specific latency thresholds, HTTP failure threshold, genuine application error threshold, rate-limit threshold, check threshold, and successful create/update count thresholds.

#### Retained Evidence

- `results/write-load/write-3vus-20261125-001.json`
- `results/write-load/write-10vus-20261125-001.json`

The summaries were checked to confirm that they do not contain `setup_data` or a JWT-shaped token string.

#### Database Reconciliation and Cleanup

The database records were reconciled against each run marker. Every successful creation had a corresponding successful update and unique village name. Audit-log verification confirmed 321 CREATE and 321 UPDATE records for the 3-VU run, and 1,057 CREATE and 1,057 UPDATE records for the 10-VU run, attributed to the dedicated EDITOR test account.

Both runs were cleaned using `backend/scripts/cleanup-performance-write.ts`. Each cleanup was preceded by a dry run and constrained to the exact run ID and isolated performance database.

Final database verification confirmed:

- 50,000 baseline villages remained.
- 50,000 alternative names remained.
- Zero villages with a `K6_PERF_WRITE:` marker remained.
- Zero audit records remained in the isolated performance database after cleanup.

#### Interpretation and Limitations

The 10-VU workload increased HTTP throughput from 10.58 req/s to 34.82 req/s. Overall average latency increased from 32.08 ms to 34.06 ms, and overall P95 increased from 50.53 ms to 65.74 ms. Both workloads remained within the predefined thresholds and recorded no genuine application errors or HTTP 429 responses.

These results describe the tested authenticated create-and-update workload in the isolated performance environment. They do not establish production capacity or behavior at concurrency levels beyond those tested. The historical create-only benchmark is not directly comparable because its operation mix and duration differ.

Docker clean-deployment verification and independent supplementary SQL-plan reproduction are separate assignment requirements and are not claimed as completed by these write-load results.

## Independent SQL Execution-Plan Benchmark

### Objective

Evaluate the interaction between village search query restructuring and PostgreSQL trigram indexing independently of HTTP-level performance measurements.

### Environment

- PostgreSQL 17.11.
- Isolated database: `qaryati_sql_plan_test`.
- Dataset: 50,000 villages and 50,000 alternative names.
- Five measured repetitions per configuration and search scenario.
- Warm-up executions before measured runs.

### Benchmark Configurations

1. Baseline OR EXISTS without trigram indexes.
2. Baseline OR EXISTS with trigram indexes.
3. Two-branch UNION without trigram indexes.
4. Two-branch UNION with trigram indexes.

Each configuration is evaluated using selective, medium, and broad search scenarios.

### Execution

The benchmark script is located at:

`load-tests/sql/benchmark-plans.ps1`

Before execution, create a dedicated copy of the performance database and verify that all three trigram indexes exist.

The script must never target the main application database or the original performance database.

From the repository root, execute:

```powershell
powershell -ExecutionPolicy Bypass -File .\load-tests\sql\benchmark-plans.ps1
```

The script temporarily removes trigram indexes from the isolated database and recreates them after testing.

After execution, independently verify that all three indexes have been restored. If execution is forcibly interrupted, index restoration may require manual intervention.

### Generated Evidence

The benchmark generates:

- 60 JSON execution plans.
- `execution-times.csv`
- `summary.csv`

Results are stored under:

`load-tests/results/sql-plans/`

Preserve existing evidence before repeating the benchmark because the script uses fixed output filenames.

### Verified Results — November 25, 2026

| Configuration | Selective (ms) | Medium (ms) | Broad (ms) |
|---|---:|---:|---:|
| Baseline without indexes | 412.588 | 194.852 | 175.481 |
| Baseline with indexes | 153.828 | 133.116 | 193.812 |
| UNION without indexes | 303.537 | 193.851 | 226.016 |
| UNION with indexes | 122.242 | 99.887 | 146.749 |

All values represent median SQL execution times across five measured repetitions.

The indexed UNION configuration achieved the lowest median execution time in all three tested scenarios.

Representative selective-search execution plans confirmed correct matching-row counts and use of the alternative-name trigram index. Both representative plans retained a sequential scan on the villages table.

Arabic search-term encoding was independently verified using UTF-8 and PostgreSQL Unicode literals.

All three trigram indexes were verified in both the original performance database and the isolated SQL-plan database after testing.

These results are local SQL-level measurements and must not be interpreted as production capacity or equivalent HTTP-level improvements.

Clean Docker deployment verification was also completed separately and is documented in `docs/deployment.md` and Section 11.16 of `docs/performance-report.md`.
