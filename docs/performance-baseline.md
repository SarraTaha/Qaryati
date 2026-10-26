# Performance baseline — development rotation 1

## Scope and reproducibility

- Owner: Student Four
- Baseline branch: `test/k6-performance-baseline`
- Starting commit: `9f3311d` (`origin/develop` after prerequisite merges)
- Dataset: `villages-perf-v1`, 5,000 isolated villages by default
- Workloads: read-heavy village list/search/detail; authenticated village create
- Security: normal JWT/RBAC and throttling remain enabled

The external-geocoding work was merged before the official read-heavy run. The
authenticated-write figures below remain clearly marked as preliminary because
the post-merge Docker run could not be started in the same session.

## Execution record

The read-heavy column is the official post-merge baseline. The authenticated
write column is real pre-merge measured data, but remains **preliminary** until
the equivalent post-merge run is completed. Raw k6 JSON remains local under the
ignored `load-tests/results/` directory.

| Field                       | Read-heavy                                                                                                           | Authenticated write                                                                                                                               |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Commit SHA                  | `cb133cfd8774191806ae97c67a35db26e954bc15`                                                                           | `7e73eef509fc1c4818a440f130b4bb81bc2dd44a` (preliminary)                                                                                           |
| Date/time and timezone      | 2026-10-26, Asia/Jerusalem                                                                                           | same session                                                                                                                                      |
| Dataset rows/version        | 5,000 seeded / `villages-perf-v1`                                                                                    | 5,000 seeded; 5,120 total at inspection / `villages-perf-v1`                                                                                      |
| VUs / duration              | 10 / 2m                                                                                                              | 3 / 1m                                                                                                                                            |
| Average response time       | 4.02 ms                                                                                                              | 11.11 ms                                                                                                                                          |
| p95 latency                 | 6.93 ms                                                                                                              | 33.70 ms                                                                                                                                          |
| Throughput (requests/s)     | 139.78                                                                                                               | 5.86                                                                                                                                              |
| Genuine error rate          | 0.00%                                                                                                                | 0.00%                                                                                                                                             |
| HTTP 429 rate               | 97.64% (16,512/16,911 scenario requests)                                                                             | 71.75% (254/354 scenario requests)                                                                                                                |
| Machine/container resources | i7-12700H, 14 cores/20 logical, 16 GB RAM; PostgreSQL 29.3 MiB sampled                                               | same                                                                                                                                              |
| Exact command               | `k6 run -e VUS=10 -e DURATION=2m --summary-export=load-tests/results/read-baseline.json load-tests/villages-read.js` | `k6 run -e VUS=3 -e DURATION=1m -e RUN_ID=baseline-premerge --summary-export=load-tests/results/write-baseline.json load-tests/villages-write.js` |

The combined latency values are dominated by fast 429 responses and must not be
presented as successful endpoint latency. The global in-memory limit of 100
requests per 60 seconds is the confirmed throughput gate for a single-source
load generator. It is an expected security control, not an application failure.
Repeat the authenticated-write run from a fresh, equivalent throttler window
to replace its preliminary figures.

## Bottleneck investigation

### Measured findings

- The configured throttler, not database execution, dominated both high-rate
  scenarios. This is confirmed by the recorded 429 rates.
- The representative search/count query used a sequential scan over 5,120
  villages and completed in 3.382 ms with 106 shared-buffer hits on this dataset.
  Therefore search is **not yet a confirmed latency bottleneck** at this size.

### Future-scale candidate, not yet confirmed

Village search currently uses leading-wildcard `ILIKE` for Arabic, English and
alternative names and performs both a count query and a page query. Ordinary
B-tree name indexes generally cannot serve a leading-wildcard pattern. This is
a reason to measure, not proof of a bottleneck.

### Evidence to collect

1. Compare tagged k6 timings for `villages-list`, `villages-search` and
   `village-detail` under identical load.
2. Run `EXPLAIN (ANALYZE, BUFFERS)` for the exact search/count SQL on the
   versioned dataset.
3. Record scanned rows, planning/execution time, buffers and container CPU.
4. Confirm that 429, 401/403 and 409 responses are not misclassified as DB
   latency or application failure.

### Rotation-two optimization plan

If a larger equivalent dataset or endpoint-specific successful-request metrics
confirm search scans dominate, test a migration enabling
`pg_trgm` and appropriate GIN indexes for the searched name columns. Repeat the
same workloads with the same dataset, VUs, duration, pacing and environment.
Preserve both before and after outputs. Do not implement the optimization until
the baseline has been captured.

## Ordinary verification

Record actual outcomes here after running:

- `pnpm --dir backend lint`: PASS
- `pnpm --dir backend build`: PASS
- `pnpm --dir backend exec jest --runInBand --cacheDirectory ..\\tmp\\jest-cache`:
  PASS — 24 suites, 213 tests
- k6 script syntax (`node --check`): PASS
- k6 read smoke: PASS — 100% checks, 0% genuine errors
- k6 write smoke: PASS — 100% checks, 0% genuine errors
- official post-merge read baseline: PASS — 100% checks, 0% genuine errors
- authenticated-write baseline: preliminary PASS; post-merge rerun pending
