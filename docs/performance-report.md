# Qaryati — Performance Optimization Report
> **Report update — November 24, 2026:** Sections 1–10 preserve the
> historical performance investigation using the original 5,000-village
> dataset. Section 11 presents the latest controlled comparison using
> 50,000 villages and supersedes the earlier optimization conclusion.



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


## 11. Controlled Trigram Search Optimization — November 24, 2026

### 11.1 Objective

Evaluate whether restructuring village search into two UNION branches,
supported by PostgreSQL trigram indexes, improves search performance
while preserving functional correctness and pagination semantics.

The earlier 5,000-village experiments remain documented as historical
evidence. This section represents the latest optimization assessment.

### 11.2 Test Environment

- Backend: NestJS with TypeORM
- Database: PostgreSQL 17
- Database name: `qaryati_performance_test`
- Dataset: 50,000 villages and 50,000 alternative names
- Load testing: Grafana k6 v2.3.0 through Docker
- Virtual users: 10
- Duration: 120 seconds per measured run
- Warm-up: 30 seconds before each measured run
- Sleep between iterations: 0.2 seconds
- Database connection pool size: 10
- Test-only throttling limit: 10,000 requests per 60 seconds
- Base commit: `645be1f`
- Optimization branch: `perf/trigram-search`

Both implementations used the same database, dataset, workload,
configuration and experimental trigram indexes.

PostgreSQL table statistics were updated before benchmarking.

### 11.3 Optimization Design

The baseline search implementation uses a materialized CTE with
an OR condition and a correlated EXISTS subquery for alternative names.

The optimized implementation separates matching into two branches:

1. Match Arabic and English canonical village names.
2. Match alternative names and join them to their corresponding villages.

The branches are combined using UNION to eliminate duplicate villages.

Three PostgreSQL GIN trigram indexes support substring search:

- `villages.name_ar`
- `villages.name_en`
- `village_alternative_names.name`

The implementation preserves:

- Parameterized search values.
- Literal wildcard escaping.
- Governorate filtering in both UNION branches.
- Deterministic sorting.
- Exact total counts.
- Pagination metadata.
- Empty-page total preservation.
- Alternative-name matching without duplicate villages.
- The existing TypeORM path for requests without search.

The materialized CTE and LEFT JOIN LATERAL pagination strategy
are retained.

### 11.4 Benchmark Methodology

Five baseline runs and five optimized runs were executed in
alternating order:

Baseline 1, Optimized 1, Baseline 2, Optimized 2,
Baseline 3, Optimized 3, Baseline 4, Optimized 4,
Baseline 5, Optimized 5.

Each measured run lasted two minutes and was preceded by a
30-second warm-up excluded from the reported measurements.

The workload includes:

- Paginated village listing.
- Broad village search.
- Medium-selectivity village search.
- Highly selective village search.
- Individual village details.

The Arabic canonical-name search terms matched approximately:

| Search category | Matching canonical names |
|---|---:|
| Broad | 50,000 |
| Medium | 1,111 |
| Selective | 11 |

Alternative-name matches may affect the final API result counts.

Both implementations were evaluated using identical experimental
trigram indexes. Therefore, this comparison measures the effect of
query restructuring in an indexed environment rather than isolating
the performance contribution of the indexes themselves.

### 11.5 Individual Run Results

All latency values are expressed in milliseconds.

| Run | Overall Avg | Overall P95 | Throughput (req/s) |
|---|---:|---:|---:|
| Baseline 01 | 84.70 | 154.55 | 79.56 |
| Optimized 01 | 42.37 | 143.46 | 120.29 |
| Baseline 02 | 84.40 | 152.78 | 79.70 |
| Optimized 02 | 44.25 | 149.75 | 117.62 |
| Baseline 03 | 86.64 | 161.37 | 78.26 |
| Optimized 03 | 43.66 | 148.15 | 118.51 |
| Baseline 04 | 85.15 | 155.08 | 79.22 |
| Optimized 04 | 61.98 | 165.76 | 97.15 |
| Baseline 05 | 84.89 | 154.89 | 79.40 |
| Optimized 05 | 61.45 | 164.31 | 97.71 |

### 11.6 Median Performance Comparison

The following values represent the median of five per-run
measurements for each implementation. They are not pooled
request-level percentiles.

| Metric | Baseline | Optimized | Change |
|---|---:|---:|---:|
| Overall average latency | 84.89 ms | 44.25 ms | -47.9% |
| Overall P95 latency | 154.89 ms | 149.75 ms | -3.3% |
| Selective search average | 126.38 ms | 24.47 ms | -80.6% |
| Selective search P95 | 149.10 ms | 35.75 ms | -76.0% |
| Medium search average | 123.12 ms | 23.80 ms | -80.7% |
| Medium search P95 | 145.70 ms | 34.73 ms | -76.2% |
| Broad search average | 142.13 ms | 137.30 ms | -3.4% |
| Broad search P95 | 171.60 ms | 167.36 ms | -2.5% |
| Village listing average | 20.93 ms | 21.89 ms | +4.6% |
| Village listing P95 | 29.52 ms | 35.19 ms | +19.2% |
| Village detail average | 12.06 ms | 13.69 ms | +13.5% |
| Village detail P95 | 17.45 ms | 23.78 ms | +36.3% |
| Throughput | 79.40 req/s | 117.62 req/s | +48.1% |

Negative latency changes indicate improvement.
Positive throughput changes indicate improvement.

### 11.7 Acceptance Criteria

The optimization was evaluated against the following criteria:

| Criterion | Observed result | Status |
|---|---|---|
| Selective search average improves by at least 30% | 80.6% reduction | Passed |
| Selective search P95 improves by at least 30% | 76.0% reduction | Passed |
| Medium search median latency does not regress by more than 10% | Average and P95 improved | Passed |
| Broad search median latency does not regress by more than 10% | Average and P95 improved | Passed |
| Overall median P95 does not regress | No observed median regression; run ranges overlap | Passed |
| Genuine application errors remain absent | 0% | Passed |
| HTTP 429 responses remain absent | 0% | Passed |
| Configured k6 thresholds pass | All ten runs passed | Passed |

All ten measured runs completed with zero HTTP failures
and all configured checks passing.

### 11.8 Functional Verification

The village E2E test suite was executed against the isolated
`qaryati_audit_test` database before and after applying the
new trigram-index migration.

| Verification | Result |
|---|---|
| Village E2E tests before migration | 85/85 passed |
| Additive trigram-index migration | Passed |
| PostgreSQL index verification | 3/3 confirmed |
| Village E2E tests after migration | 85/85 passed |
| Backend application build | Passed |
| ESLint for modified backend files | Passed |
| Village-service unit tests | 41/41 passed |
| Git whitespace validation for tracked and staged changes | Passed |


The verified scenarios include Arabic and English search,
alternative names, duplicate prevention, governorate filtering,
sorting, pagination, out-of-range pages, empty results,
SQL injection payload handling and literal wildcard handling.

### 11.9 Database Migration

A new additive TypeORM migration was introduced:

`1761640000000-add-village-trigram-indexes.ts`

The migration enables the PostgreSQL `pg_trgm` extension
and creates the following GIN indexes:

- `idx_villages_name_ar_trgm`
- `idx_villages_name_en_trgm`
- `idx_alternative_names_name_trgm`

The migration was successfully applied and verified against
the isolated audit test database.

The rollback removes the three indexes while retaining
the shared pg_trgm extension.

Existing historical migrations were not modified.

The formal migration was not applied to the performance
database during this experiment because equivalent experimental
indexes were already present.

The experimental indexes in `qaryati_performance_test` and
the migration-created indexes in `qaryati_audit_test` were
compared using PostgreSQL's `pg_indexes` catalog.

All three index definitions matched in their target tables,
indexed columns, GIN access method, and `gin_trgm_ops`
operator class. Neither configuration used partial-index
predicates.

The only observed difference was the index names.

This confirms that the experimental and migration-created
indexes are structurally equivalent.



### 11.10 Limitations and Trade-offs

- The optimized implementation substantially improves selective
  and medium-selectivity search latency.

- Broad search satisfies the median-based acceptance criterion,
  but the observed median reduction is modest.

- Optimized runs 04 and 05 exhibited a system-wide increase in
  latency across all measured endpoints compared with optimized
  runs 01-03. Village listing average latency increased to
  approximately 41-42 ms, while detail average latency increased
  to approximately 33 ms.

- Broad search P95 also exceeded the corresponding baseline by
  more than 10% in optimized runs 04 and 05. However, the slowdown
  was not isolated to search endpoints. Its cause remains
  unexplained, and environmental noise or resource contention
  are possible but unconfirmed explanations.

- All ten measured runs are retained in the reported results.
  No unfavorable measurements were excluded.

- Village listing and detail endpoints exhibited higher median
  latency, particularly at P95. Detail latency was also slightly
  higher during optimized runs 01-03.

- Overall median P95 decreased from 154.89 ms to 149.75 ms.
  However, the baseline run range (152.78-161.37 ms) overlaps
  with the optimized run range (143.46-165.76 ms). Therefore,
  the median-based no-regression criterion was satisfied, but
  a reliable overall P95 improvement has not been established.

- The benchmark uses a closed-loop workload. Faster requests
  increase the achieved request rate, meaning that latency
  reduction and throughput improvement are related outcomes
  rather than independent performance gains.

- Overall average latency depends on the tested workload mix,
  which gives approximately equal representation to listing,
  broad search, medium search, selective search and detail
  requests. Different production traffic distributions may
  produce different aggregate results.

- The measurements do not establish the cause of the observed
  listing and detail regressions.

- The independent performance contribution of the trigram
  indexes was not isolated by the HTTP comparison.

- Search terms shorter than three characters may not benefit
  from trigram indexing and can require sequential scans.

- GIN indexes introduce additional storage and write-maintenance
  costs that have not yet been quantified.

- Creating indexes may affect concurrent writes during deployment.
  Production migration permissions and deployment conditions
  require separate consideration.

- The benchmark uses a synthetic dataset, one local environment
  and a single concurrency level.

- Full authenticated write-load verification and broader release
  verification remain pending.

- These results do not constitute production-level performance
  guarantees or statistical proof of improvement under every
  workload.

### 11.11 Reproducibility and Evidence

The ten measured k6 summary files are stored under:

`load-tests/results/trigram-search/`

Baseline summaries:

- `baseline-01.json`
- `baseline-02.json`
- `baseline-03.json`
- `baseline-04.json`
- `baseline-05.json`

Optimized summaries:

- `optimized-01.json`
- `optimized-02.json`
- `optimized-03.json`
- `optimized-04.json`
- `optimized-05.json`

All ten measured summary files are retained in the repository
under `load-tests/results/trigram-search/` as reproducible
benchmark evidence.

The workload is defined in `load-tests/villages-read.js`,
including the new medium-selectivity search scenario and its
endpoint-specific latency thresholds.

### 11.12 Updated Conclusion

The controlled 50,000-village experiment demonstrates a substantial
performance improvement for selective and medium-selectivity village
search in the tested indexed environment.

Median selective and medium search average latencies decreased
by approximately 80%, satisfying the predefined performance
acceptance criteria.

Median overall average latency decreased by 47.9%, while median
throughput increased by 48.1%. These are related outcomes of
the closed-loop benchmark and depend on the tested workload mix.
They should not be interpreted as independent performance gains
or generalized to all production traffic distributions.

The overall median P95 no-regression criterion was satisfied.
However, overlapping run ranges prevent a reliable claim of
overall P95 improvement.

All ten benchmark runs passed their configured thresholds without
recorded HTTP failures, genuine application errors or rate-limited
responses.

Functional verification also succeeded, with all 85 village E2E
tests passing both before and after applying the new migration.

Based on the measured search improvements and functional verification,
the two-branch UNION implementation and additive trigram-index migration
are recommended for retention, subject to final release review.

The system-wide slowdown observed in optimized runs 04 and 05,
the listing and detail latency regressions, and unmeasured index
write-maintenance costs remain documented limitations.

This conclusion supersedes the earlier experimental optimization
conclusion in Section 10 without removing its historical evidence.

### 11.13 Independent SQL-Level Verification

An independent repository review on November 24, 2026,
included additional PostgreSQL query-plan experiments to
investigate the interaction between query restructuring and
trigram indexing.

The reviewer used PostgreSQL 16 in a separate sandbox environment
with a different locale from the original PostgreSQL 17 environment.

The dataset was generated using the project's existing performance
seed script and contained 50,000 villages and 50,000 alternative
names.

The following results were reported by the independent reviewer
as medians of five EXPLAIN ANALYZE runs per configuration.

| Query and index configuration | Selective | Medium | Broad |
|---|---:|---:|---:|
| Previous query without trigram indexes | 94 ms | 108 ms | 81 ms |
| Previous query with trigram indexes | 75 ms | 74 ms | 85 ms |
| Two-branch UNION without trigram indexes | 72 ms | 77 ms | 115 ms |
| Two-branch UNION with trigram indexes | 2.4 ms | 3.6 ms | 78 ms |

The reviewer observed a sequential scan on the villages table
for the previous query with trigram indexes.

The results indicate that the combination of query restructuring
and trigram indexing provides the largest benefit for selective
and medium-selectivity searches.

For selective search, the indexed UNION query was approximately
31 times faster at SQL level than the previous indexed query.

These measurements provide supplementary evidence for the
interaction between query structure and index usage.

They do not replace the original HTTP benchmarks, independently
establish HTTP-level index benefits, or guarantee equivalent
timings in the PostgreSQL 17 environment.

The SQL timings and query-plan observations were reported by
the independent reviewer. Raw EXPLAIN ANALYZE output was not
included in the repository and these measurements have not been
independently reproduced by the project team.

The independent review also reported:

- Successful backend build.
- Zero TypeScript compilation errors, including test files.
- Successful ESLint verification across backend source and tests.
- 247/247 passing unit tests across 28 suites.
- Successful application of all 15 migrations to an empty database.
- Successful rollback and reapplication of the trigram-index migration.
- Confirmation of Arabic trigram support.
- Recalculation of the ten k6 benchmark summaries, matching the
  documented medians within rounding precision.

The reviewer could not execute the village E2E suite successfully
because of a sandbox environment issue. The project's locally
executed E2E results remain the functional verification evidence
for this optimization.