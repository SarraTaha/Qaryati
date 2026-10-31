# Qaryati — Performance Optimization Report

## 1. Objective

Evaluate Qaryati's performance under read-heavy and authenticated write workloads, investigate database bottlenecks, and assess an evidence-based optimization of village search and pagination.

## 2. Test Environment

- Backend: NestJS with TypeORM
- Database: PostgreSQL 17, isolated `qaryati_performance_test`
- Dataset: `villages-perf-v1`, initially seeded with 5,000 villages and 5,000 alternative names
- Load testing: Grafana k6 v2.3.0 through Docker
- Read scenario: 10 VUs for 60 seconds
- Write scenario: 3 VUs for 30 seconds
- Test-only throttling configuration: 10,000 requests per 60 seconds
- Comparison code base: `56f9f7d`, with the search optimization applied as uncommitted changes for the After run

The performance database was kept separate from the main application database.

## 3. Initial Baseline and Throttling Bottleneck

The initial baseline, recorded on October 26, 2026, at commit `7e73eef509fc1c4818a440f130b4bb81bc2dd44a`, produced HTTP 429 rates of 97.64% for reading and 71.75% for writing.

The application throttler was the dominant limitation in this test. Most requests were rejected before performing normal endpoint operations.

These results were preserved for historical analysis but excluded from database-performance comparisons.

The isolated performance environment subsequently used a higher throttling limit to measure application behavior without this interference.

## 4. Clean Baseline

| Metric | Read | Write |
|---|---:|---:|
| Average latency | 33.23 ms | 49.26 ms |
| P95 latency | 54.61 ms | 65.15 ms |
| Throughput | 99.26 req/s | 5.46 req/s |
| Requests | 5,984 | 166 |
| HTTP failure rate | 0% | 0% |
| HTTP 429 rate | 0% | 0% |

Both scenarios passed their configured checks.

## 5. Bottleneck Investigation

### PostgreSQL JIT

An earlier diagnostic query exhibited approximately 441.49 ms execution time with substantial JIT overhead, compared with 10.44 ms with JIT disabled for that transaction.

After updating statistics, execution was approximately 9.59 ms.

A later representative query had estimated cost below the configured JIT threshold of 100,000 and did not invoke JIT. Therefore, globally disabling JIT was not adopted as an optimization.

### Trigram Index

An experimental GIN trigram index accelerated one forced-index selective query from approximately 7.68 ms to 1.93 ms.

However, PostgreSQL did not automatically select the index for the representative workload, and common-name queries did not show meaningful improvement. The experimental index was removed.

### Connection Pool

A 10-VU, 20-second diagnostic achieved approximately 38.99 ms average latency and 68.91 ms P95 without establishing connection-pool exhaustion.

No arbitrary pool-size increase was adopted.

### Village Search and Pagination

The original `findAll()` implementation executed separate SQL operations for total counting and retrieving a sorted page.

This approach could repeat search filtering over village and alternative-name records.

A materialized common table expression was investigated to reuse filtered matches for total counting and pagination.

## 6. Optimization Implemented

The experimental implementation uses a `MATERIALIZED` CTE for search requests and derives both the total count and the requested page from the filtered set.

A `LEFT JOIN LATERAL` preserves the total count when a requested page is empty.

The implementation preserves the public pagination response structure, parameterized search, governorate filtering, validated sorting and alternative-name matching.

Requests without a search term continue using the existing implementation.

New unit tests cover optimized search results and empty-page total preservation.

## 7. Before/After Measurements

The original and optimized village-search implementations were compared across three alternating pairs of Grafana k6 read-workload runs on October 31, 2026.

The original version was executed from a separate Git worktree at commit `56f9f7d`; the optimized version used the same code base with the local search changes applied. Both versions used the same PostgreSQL performance database, containing 5,000 villages and 5,000 alternative names.

All six runs used Grafana k6 v2.3.0, 10 virtual users, a 60-second duration, the same `villages-read.js` workload, and a test-only throttling limit of 10,000 requests per 60 seconds.

The execution sequence was Before 1 → After 1 → Before 2 → After 2 → Before 3 → After 3.

### 7.1 Individual Run Results

| Metric | Before 1 | After 1 | Before 2 | After 2 | Before 3 | After 3 |
|---|---:|---:|---:|---:|---:|---:|
| Overall average latency (ms) | 35.07 | 26.96 | 31.37 | 30.09 | 28.35 | 27.05 |
| Overall P95 latency (ms) | 59.71 | 48.81 | 53.43 | 63.91 | 51.30 | 56.13 |
| Search average latency (ms) | 40.69 | 34.23 | 36.85 | 37.42 | 34.52 | 34.36 |
| Search P95 latency (ms) | 63.65 | 50.78 | 53.86 | 72.98 | 55.38 | 62.15 |
| Throughput (requests/sec) | 97.38 | 105.82 | 101.03 | 102.10 | 104.25 | 105.31 |
| Total HTTP requests | 5,882 | 6,392 | 6,095 | 6,173 | 6,284 | 6,377 |
| Genuine application errors | 0% | 0% | 0% | 0% | 0% | 0% |
| HTTP 429 rate | 0% | 0% | 0% | 0% | 0% | 0% |
| Checks passed | 100% | 100% | 100% | 100% | 100% | 100% |

### 7.2 Median Comparison Across Three Runs

The following table compares the median of the three per-run metric values for each implementation. It does not represent a pooled median of individual HTTP requests.

| Metric | Original median | Optimized median | Observed change |
|---|---:|---:|---:|
| Overall average latency | 31.37 ms | 27.05 ms | 13.8% lower |
| Overall P95 latency | 53.43 ms | 56.13 ms | 5.1% higher |
| Search average latency | 36.85 ms | 34.36 ms | 6.8% lower |
| Search P95 latency | 55.38 ms | 62.15 ms | 12.2% higher |
| Throughput | 101.03 req/s | 105.31 req/s | 4.2% higher |

### 7.3 Interpretation

The optimized implementation showed a lower median search-average latency, but its median search P95 latency was higher. In the second paired run, the optimized search was slower than the original implementation on both average latency and P95 latency.

The original implementation also became faster across successive runs, while unchanged endpoints such as village details showed performance differences between versions. These observations suggest that environmental variability, caching, scheduling, or other runtime factors may have influenced the measurements.

The repeated results therefore do not establish a consistent search-performance improvement, especially at the tail of the latency distribution.

All six runs completed without genuine application errors, HTTP 429 responses, or failed checks.

### 7.4 Reproducibility

The corresponding raw k6 summary files are stored locally and excluded from Git:

- `load-tests/results/read-before-run1.json`
- `load-tests/results/read-after-run1.json`
- `load-tests/results/read-before-run2.json`
- `load-tests/results/read-after-run2.json`
- `load-tests/results/read-before-run3.json`
- `load-tests/results/read-after-run3.json`

The previous single-run comparison is retained in historical local artifacts but is superseded by this repeated-run analysis for the report's primary comparison.

## 8. Verification

After implementing the optimization:

- Backend build: passed
- Workspace ESLint: passed
- Backend unit tests: 247 passed across 28 suites
- Backend E2E tests: 193 passed across 12 suites when run sequentially with a 30-second test timeout
- Git whitespace validation: passed
- Village-search unit tests: 41 passed, including new tests for optimized search results and empty-page total-count preservation.
- Village-search E2E parity verification: 85 tests passed, including seven new comparison scenarios between the original TypeORM query and the optimized HTTP endpoint.
- The new E2E scenarios cover search behavior, alternative-name matching, governorate filtering, sorting, pagination, and empty-page behavior.
- TypeScript checking of test sources still reports 20 errors across seven pre-existing teammate test files; these remain unresolved and are not counted as passing checks. The backend application build passed.

An earlier parallel E2E run encountered setup-hook timeouts and was not considered a successful verification run.

## 9. Limitations and Trade-offs

- The HTTP Before/After comparison includes three alternating runs per implementation under the same nominal workload. However, three short runs are insufficient to establish statistical significance or production-level performance guarantees.
- The results were mixed: median search-average latency decreased by 6.8%, while median search P95 latency increased by 12.2%. Therefore, the optimization cannot be described as consistently faster.
- Performance also changed on endpoints unaffected by the optimization, suggesting possible environmental variability, caching effects, or runtime scheduling differences.
- The tests used one local machine, a 5,000-village dataset, 10 virtual users, and a 60-second read scenario. Results may differ with larger datasets, different search terms, higher concurrency, or production infrastructure.
- Materializing filtered results can restrict PostgreSQL planner optimizations and may increase memory consumption or temporary-storage costs for larger result sets.
- Preserving an exact total count can still require examining all matching rows.
- Database diagnostic queries and HTTP k6 measurements represent different levels of evidence and should not be directly equated.
- Test-source TypeScript checking still reports 20 errors across seven existing teammate test files. The backend application build and the specified executed tests passed, but the remaining errors require separate resolution.
- Additional controlled benchmarks, representative queries, and database execution-plan comparisons are needed before deciding whether to retain the experimental search optimization for production.
## 10. Conclusion

Qaryati established successful read and authenticated write performance baselines, investigated PostgreSQL execution plans, and evaluated a focused optimization of village search and pagination.

The experimental implementation uses a materialized CTE to reuse filtered search results for counting and pagination. Unit and E2E parity tests verified the expected behavior in the tested scenarios, including alternative-name matching, filtering, sorting, and empty-page pagination.

Six alternating k6 measurements were completed: three runs of the original implementation and three runs of the optimized implementation. All runs passed their configured checks without recorded application errors or HTTP 429 responses.

The optimized implementation achieved a 6.8% lower median search-average latency and 4.2% higher median overall throughput. However, median search P95 latency increased by 12.2%, and individual run results varied.

Consequently, the optimization demonstrated functional correctness in the tested scenarios but did not establish a consistent performance advantage. The results should be treated as experimental evidence rather than proof of production-level improvement.

Further benchmarking with representative datasets, larger workloads, controlled runtime conditions, and PostgreSQL execution-plan analysis is recommended before making a final production adoption decision.