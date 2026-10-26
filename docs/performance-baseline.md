# Performance baseline — development rotation 1

## Scope and reproducibility

- Owner: Student Four
- Baseline branch: `test/k6-performance-baseline`
- Starting commit: `7e73eef` (`origin/develop` at implementation start)
- Dataset: `villages-perf-v1`, 5,000 isolated villages by default
- Workloads: read-heavy village list/search/detail; authenticated village create
- Security: normal JWT/RBAC and throttling remain enabled

The external geocoding branch had not yet been merged into `develop` when the
infrastructure was prepared. Refresh this commit field and rerun all validation
after that reviewed PR merges and before recording the official baseline.

## Execution record

The following is a **pre-merge preliminary baseline**. It is real measured data,
but it must be repeated after the external-geocoding PR is reviewed and merged.
Raw k6 JSON remains local under the ignored `load-tests/results/` directory.

| Field                       | Read-heavy                                                                                                           | Authenticated write                                                                                                                               |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Commit SHA                  | `7e73eef509fc1c4818a440f130b4bb81bc2dd44a`                                                                           | same                                                                                                                                              |
| Date/time and timezone      | 2026-10-26, Asia/Jerusalem                                                                                           | same session                                                                                                                                      |
| Dataset rows/version        | 5,000 seeded; 5,120 total at inspection / `villages-perf-v1`                                                         | same                                                                                                                                              |
| VUs / duration              | 10 / 2m                                                                                                              | 3 / 1m                                                                                                                                            |
| Average response time       | 3.91 ms                                                                                                              | 11.11 ms                                                                                                                                          |
| p95 latency                 | 6.80 ms                                                                                                              | 33.70 ms                                                                                                                                          |
| Throughput (requests/s)     | 140.65                                                                                                               | 5.86                                                                                                                                              |
| Genuine error rate          | 0.00%                                                                                                                | 0.00%                                                                                                                                             |
| HTTP 429 rate               | 97.64% (16,518/16,917 scenario requests)                                                                             | 71.75% (254/354 scenario requests)                                                                                                                |
| Machine/container resources | i7-12700H, 14 cores/20 logical, 16 GB RAM; PostgreSQL 29.3 MiB sampled                                               | same                                                                                                                                              |
| Exact command               | `k6 run -e VUS=10 -e DURATION=2m --summary-export=load-tests/results/read-baseline.json load-tests/villages-read.js` | `k6 run -e VUS=3 -e DURATION=1m -e RUN_ID=baseline-premerge --summary-export=load-tests/results/write-baseline.json load-tests/villages-write.js` |

The combined latency values are dominated by fast 429 responses and must not be
presented as successful endpoint latency. The global in-memory limit of 100
requests per 60 seconds is the confirmed throughput gate for a single-source
load generator. It is an expected security control, not an application failure.
The write run followed the read run; repeat each official run from a fresh,
equivalent throttler window after all prerequisite PRs merge.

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
  PASS — 22 suites, 189 tests
- k6 script syntax (`node --check`): PASS
- k6 read smoke: PASS — 100% checks, 0% genuine errors
- k6 write smoke: PASS — 100% checks, 0% genuine errors
- preliminary full read/write baselines: PASS thresholds; official rerun pending
  prerequisite geocoding merge
