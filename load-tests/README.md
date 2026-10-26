# Qaryati performance baseline

These scripts exercise only a disposable development/test database. Never point
them at production. The dataset is tagged `villages-perf-v1`, and write-test
villages use a `K6_PERF_WRITE:` marker so reset is deterministic.

## Concepts

- k6 sends controlled HTTP traffic and records timing and correctness metrics.
- A virtual user (VU) behaves like one concurrent client repeating a scenario.
- `avg` is the mean response time; p95 means 95% of requests completed at or
  below that latency. Throughput is requests per second. Error rate is the
  fraction of requests that genuinely failed.
- Realistic data volume matters because SQL plans and search costs can change
  dramatically between tens and thousands of rows.
- Qaryati globally throttles clients to 100 requests per 60 seconds and login
  to 10 per 60 seconds. HTTP 429 is therefore recorded separately as
  `rate_limit_rate`, not hidden as an application failure.
- Before/after comparisons are valid only with the same commit, dataset,
  machine, VUs, duration, pacing and environment.

## Prerequisites and isolated setup

1. Start PostgreSQL and the backend, then apply migrations.
2. Choose a test-only editor password; do not commit it.
3. Seed the versioned 5,000-village dataset and isolated editor account.

```powershell
docker compose up -d postgres
$env:DATABASE_PASSWORD = "change-me"
pnpm --dir backend migration:run
$env:K6_SEED_PASSWORD = "LocalPerf123!"
pnpm --dir backend performance:seed
pnpm --dir backend dev
```

Use the same credentials for k6:

```powershell
$env:BASE_URL = "http://localhost:3000/api/v1"
$env:K6_EMAIL = "k6-editor@example.test"
$env:K6_PASSWORD = "LocalPerf123!"
```

Reset seeded and write-generated villages without touching normal data:

```powershell
pnpm --dir backend performance:seed -- --reset-only
```

## Day 1: reproducible workloads

Run a short smoke test first, then the controlled baseline. A native k6 install
or the official `grafana/k6` container is acceptable.

```powershell
k6 run -e BASE_URL=$env:BASE_URL -e K6_EMAIL=$env:K6_EMAIL -e K6_PASSWORD=$env:K6_PASSWORD -e VUS=1 -e DURATION=10s load-tests/villages-read.js
k6 run -e BASE_URL=$env:BASE_URL -e K6_EMAIL=$env:K6_EMAIL -e K6_PASSWORD=$env:K6_PASSWORD -e VUS=10 -e DURATION=2m --summary-export=load-tests/results/read-baseline.json load-tests/villages-read.js
k6 run -e BASE_URL=$env:BASE_URL -e K6_EMAIL=$env:K6_EMAIL -e K6_PASSWORD=$env:K6_PASSWORD -e VUS=3 -e DURATION=1m -e RUN_ID=baseline-01 --summary-export=load-tests/results/write-baseline.json load-tests/villages-write.js
```

The read scenario mixes paginated list, name search and detail requests. The
write scenario uses one setup login and unique village names based on run, VU
and global scenario iteration, avoiding duplicate-data collisions.

## Day 2: measure and investigate

Record the exact commit and environment before each run:

```powershell
git rev-parse HEAD
docker compose ps
docker stats --no-stream
```

Capture `http_req_duration` avg/p95, `http_reqs` rate, `genuine_error_rate`,
`rate_limit_rate`, VUs and duration. Investigate status codes separately:

- 429: expected throttling pressure.
- 401/403: token, account or role setup problem.
- 409: data-collision bug in the write script.
- 5xx: genuine application/database failure.

Do not call the search query a confirmed bottleneck without evidence. Run the
query with `EXPLAIN (ANALYZE, BUFFERS)` against the seeded test database and
preserve the plan. The current candidate is leading-wildcard `ILIKE` across
current and alternative names plus the separate count query. Rotation two can
evaluate a `pg_trgm`/GIN approach only after the unoptimized baseline is saved.

Generated result JSON belongs under `load-tests/results/` and is ignored by
Git; summarize stable evidence in `docs/performance-baseline.md` instead.

## Verify, commit and open the PR

After the geocoding PR is merged, update this branch from `develop`, resolve
any real conflicts, then rerun every check and both controlled baselines:

```powershell
git fetch origin
git rebase origin/develop
pnpm lint
pnpm test
pnpm build
git rev-parse HEAD
```

Copy the measured values and exact commands into
`docs/performance-baseline.md`. Then create focused commits and push:

```powershell
git add backend/package.json backend/scripts/seed-performance-data.ts load-tests
git commit -m "test: add reproducible k6 performance workloads"
git add docs/performance-baseline.md
git commit -m "docs: record performance baseline and investigation plan"
git push -u origin test/k6-performance-baseline
```

Open a Pull Request from `test/k6-performance-baseline` into `develop`. Its
description must include the read/write workload design, commit and dataset,
commands, avg/p95/throughput/error and 429 rates, resource context, evidence,
known limitations, and the unimplemented rotation-two optimization plan.
