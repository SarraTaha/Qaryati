
# Qaryati — Performance Baseline and Investigation Report

> **Historical context — November 24, 2026:** This document preserves the original 5,000-village performance baseline and investigation. Its measurements and decisions reflect the evidence available at that stage. The latest 50,000-village optimization results and updated architectural decision are documented in Section 11 of [Performance Optimization Report](performance-report.md) and [ADR 007](adr/007-optimize-village-search-pagination.md).

## 1. Objective

Evaluate the Qaryati backend under controlled HTTP workloads, establish reproducible performance measurements, investigate potential bottlenecks, and document evidence-based optimization decisions.

Testing was conducted against a dedicated PostgreSQL performance database. No production database was used.

## 2. Test Environment

- Application: Qaryati REST API (NestJS)
- Database: PostgreSQL 17, isolated `qaryati_performance_test`
- Dataset: 5,000 test villages and 5,000 alternative village names
- Load-testing tool: Grafana k6 through Docker
- API endpoint: `http://host.docker.internal:3000/api/v1` from k6 containers
- Read workload: 10 virtual users, 60 seconds
- Write workload: 3 virtual users, 30 seconds
- Diagnostic workload: 10 virtual users, 20 seconds
- Rate-limit configuration for load testing: 10,000 requests per 60 seconds

The rate limit was raised only in the isolated test environment to measure application and database behavior without normal throttling interference.


## Rotation 1 — Invalid Baseline Due to HTTP 429

The initial performance baseline was recorded on October 26, 2026, before the external-geocoding work was merged.

- Branch: `test/k6-performance-baseline`
- Commit: `7e73eef509fc1c4818a440f130b4bb81bc2dd44a`
- Dataset: `villages-perf-v1`, 5,000 seeded villages; 5,120 total at inspection
- Machine: Intel Core i7-12700H, 14 cores / 20 logical processors, 16 GB RAM
- PostgreSQL memory: 29.3 MiB sampled
- Environment: standard application throttling enabled

| Metric | Read-heavy | Authenticated write |
|---|---:|---:|
| Virtual users | 10 | 3 |
| Duration | 120 seconds | 60 seconds |
| Average response time | 3.91 ms | 11.11 ms |
| P95 latency | 6.80 ms | 33.70 ms |
| Throughput | 140.65 req/s | 5.86 req/s |
| Genuine error rate | 0% | 0% |
| HTTP 429 rate | 97.64% (16,518/16,917) | 71.75% (254/354) |

### Original Commands

Read workload:

```powershell
k6 run -e VUS=10 -e DURATION=2m --summary-export=load-tests/results/read-baseline.json load-tests/villages-read.js
```

Write workload:

```powershell
k6 run -e VUS=3 -e DURATION=1m -e RUN_ID=baseline-premerge --summary-export=load-tests/results/write-baseline.json load-tests/villages-write.js
```

### Why This Baseline Is Invalid for Performance Comparison

The majority of requests were rejected with HTTP 429 because the application's normal global throttling limit was active.

Consequently, the reported average and p95 latencies largely describe fast rate-limit responses rather than successful village API operations.

The throttler functioned as an expected security control, but these results cannot demonstrate application or database performance.

These measurements are preserved as historical evidence and are not used as the before condition for optimization comparisons.

The later clean baseline uses an increased throttle limit exclusively in an isolated test environment.


## 3. Baseline Measurements

| Metric | Read baseline | Write baseline | Pool diagnostic |
|---|---:|---:|---:|
| Average response time | 33.23 ms | 49.26 ms | 38.99 ms |
| P95 response time | 54.61 ms | 65.15 ms | 68.91 ms |
| Throughput | 99.26 req/s | 5.46 req/s | 93.25 req/s |
| HTTP requests | 5,984 | 166 | 1,910 |

For the read and write baselines, the genuine error rate, HTTP failure rate, and HTTP 429 rate were all 0%. All recorded checks passed.

The read workload included paginated village listings, name searches, and village details. The write workload created test villages through authenticated API requests.

The write total includes a setup authentication request.

These results describe the observed test environment and should not be interpreted as production service-level guarantees.

## 4. Database Investigation

### Search Query

The village search operation uses case-insensitive matching with leading wildcards (`ILIKE '%term%'`) and checks both primary and alternative village names.

This query pattern can require sequential scanning, especially when the search term is common or the data volume is relatively small.

SQL plans were inspected using `EXPLAIN (ANALYZE, BUFFERS)`.

### Database Statistics and JIT

An initial rare-search execution with alternative-name data was observed at approximately 441.49 ms, including substantial JIT overhead.

With JIT disabled for the diagnostic transaction, execution was approximately 10.44 ms.

After updating PostgreSQL statistics using `ANALYZE`, the observed execution time was approximately 9.59 ms.

These findings demonstrate sensitivity to database statistics and execution planning. They do not, by themselves, prove a repeatable application-level latency improvement.

### Trigram Index Experiment

An experimental GIN index using `pg_trgm` was created on alternative village names in the isolated performance database.

For one selective alternative-name query:

- Sequential scan execution: approximately 7.68 ms
- Forced trigram-index execution: approximately 1.93 ms

However, PostgreSQL did not automatically select the index in the observed plans. The improvement therefore depended on forcing the execution strategy.

For a common alternative-name search, execution was approximately 11.73 ms before the index and 11.66 ms afterward, showing no meaningful demonstrated improvement.

**Decision:** Do not introduce the experimental trigram index into production migrations without further evidence that it improves representative application queries under normal planner settings.

The experimental index was removed from the performance database.

**Subsequent decision — November 24, 2026:** The historical decision above was superseded by controlled benchmarks using 50,000 villages and 50,000 alternative names. The current implementation combines a two-branch UNION query with three GIN trigram indexes introduced through an additive TypeORM migration.

The latest evidence supports retaining the optimization, subject to final team and release review. See Section 11 of [Performance Optimization Report](performance-report.md) and [ADR 007](adr/007-optimize-village-search-pagination.md) for the updated results, methodology, and limitations.

## 5. Connection Pool Investigation

A short diagnostic workload used 10 virtual users for 20 seconds.

Observed results:

- Average response time: 38.99 ms
- P95 response time: 68.91 ms
- Throughput: 93.25 requests per second
- Total HTTP requests: 1,910

Database connection observations were consistent with a pool of approximately 10 application connections, plus a monitoring connection.

The available evidence did not establish connection-pool exhaustion as the primary bottleneck.

Accordingly, no arbitrary database-pool increase was adopted.

## 6. Implemented Changes

The performance and release-engineering work included:

- Environment-configurable global request throttling
- Validation of throttling settings, with stricter production limits
- Unit tests for throttling configuration
- Dedicated and guarded performance-data seeding
- Read and write k6 workloads with endpoint-specific metrics
- A backend Docker health check
- Corrected compiled paths for backend startup and database migrations
- Docker Compose support for the throttling configuration

The full backend end-to-end suite previously passed 193 tests across 12 suites. Five throttling configuration unit tests also passed.

The backend Docker image was built and the container subsequently reached `healthy` status.

## 7. Limitations

- Measurements were obtained in a local test environment.
- Virtual-user counts and durations represent limited workloads.
- No distributed or geographically realistic network conditions were simulated.
- The diagnostic scenarios used different durations and must not be treated as controlled before/after comparisons.
- The experimental index was not adopted because representative automatic-planner improvement was not demonstrated.
- No production throughput or availability guarantee can be inferred from these results.

## 8. Conclusion

Qaryati completed controlled read and write load tests without recorded HTTP failures or rate-limit responses in the baseline runs.

The investigation identified search-query planning and database statistics as areas worth monitoring, but did not demonstrate that the experimental index or a larger connection pool would provide a reliable production improvement.

The work established measurable performance baselines, reproducible test infrastructure, configurable throttling, and verified backend container startup and health monitoring.

Further optimization should be based on repeatable before/after measurements using equivalent workloads and datasets.
