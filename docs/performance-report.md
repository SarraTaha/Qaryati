# Qaryati — Performance Optimization Report
> **Report update — November 25, 2026:** Sections 1–10 preserve the
> historical performance investigation using the original 5,000-village
> dataset. Section 11 presents the controlled trigram-search comparison
> using 50,000 villages. Section 11.14 adds the subsequently completed
> authenticated write-load benchmarks; earlier evidence is preserved.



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

- At the time of this experiment, authenticated write-load verification
  was pending. It has since been completed as documented in Section 11.14.
  Broader release verification was subsequently completed for the academic v1.0.0 release; see `docs/release-verification.md` for evidence and limitations.

- These results do not constitute production-level performance
  guarantees or statistical proof of improvement under every
  workload.

### 11.11 Reproducibility and Evidence
**JWT security remediation:** All ten retained benchmark JSON summaries
(`baseline-01` through `baseline-05` and `optimized-01` through
`optimized-05`) had their `setup_data.token` values replaced with
`[REDACTED]`. A comparison against the original tracked files confirmed
that all other benchmark data was preserved, including numerical metrics,
thresholds, and historical performance evidence.

For future runs, `load-tests/villages-read.js` uses `handleSummary()`
to export a sanitized report containing metrics, root group, and state
without `setup_data`. Set the output path using `-e SUMMARY_PATH=...`.
The authenticated write workload uses the same safe approach.

Do not use `--summary-export` or `K6_SUMMARY_EXPORT`, because these
may produce a separate unsanitized report containing setup data.

Historical Git commits remain unchanged; the original JWT findings
and accepted residual risk are documented in
`docs/release-verification.md`.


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

### 11.13 Supplementary SQL-Level Analysis — AI-Assisted Review

An AI-assisted repository review (Claude) on November 24, 2026,
reported additional PostgreSQL query-plan experiments to investigate
the interaction between query restructuring and trigram indexing.

The experiments were conducted in a separate PostgreSQL 16 sandbox
environment with a different locale from the project's original
PostgreSQL 17 benchmark environment.

The dataset was generated using the project's existing performance
seed script and contained 50,000 villages and 50,000 alternative
names.

The following SQL execution times were reported by Claude as
medians of five EXPLAIN ANALYZE runs per configuration.

| Query and index configuration | Selective | Medium | Broad |
|---|---:|---:|---:|
| Previous query without trigram indexes | 94 ms | 108 ms | 81 ms |
| Previous query with trigram indexes | 75 ms | 74 ms | 85 ms |
| Two-branch UNION without trigram indexes | 72 ms | 77 ms | 115 ms |
| Two-branch UNION with trigram indexes | 2.4 ms | 3.6 ms | 78 ms |

The AI-assisted review reported a sequential scan on the villages
table for the previous query with trigram indexes.

The reported results suggest that the combination of query
restructuring and trigram indexing provides the largest benefit
for selective and medium-selectivity searches.

For selective search, the previous indexed query took approximately
31 times as long as the indexed UNION query at SQL level
(75 ms compared with 2.4 ms).

These measurements provide supplementary evidence for the
interaction between query structure and index usage.

#### Evidence provenance and limitations

- The SQL timings and execution-plan observations were reported
  by Claude through an AI-assisted review.
- The experiments used PostgreSQL 16 rather than the project's
  PostgreSQL 17 benchmark environment.
- Raw EXPLAIN ANALYZE output is not retained in the repository.
- The original PostgreSQL 16 measurements were not independently
  reproduced at the time of the AI-assisted review. A separate
  local PostgreSQL 17 investigation was subsequently completed,
  as documented in Section 11.15.
- The reported SQL timings do not establish equivalent HTTP-level
  improvements or isolate index benefits at the HTTP level.
- These findings supplement, rather than replace, the project's
  locally executed HTTP benchmarks and functional verification.

The primary evidence supporting the optimization decision remains
the ten retained k6 benchmark summaries, the locally executed
village E2E tests, and the migration and index verification
documented in Sections 11.5–11.11.


### 11.14 Authenticated Village Write-Load Benchmark — November 25, 2026

#### Objective and Environment

Authenticated create-and-update workloads were executed to evaluate village
write behavior under two controlled concurrency levels. The tests used the
isolated PostgreSQL 17 performance database `qaryati_performance_test`, with
50,000 baseline villages and 50,000 village alternative names.

The workload used the authenticated performance EDITOR account and performed
one village creation followed by one update for each successful iteration.
Each created village carried a unique `K6_PERF_WRITE:<RUN_ID>` marker. The
test account and isolated performance environment were used; these results
are not production measurements.

#### Methodology and Configuration

Both official runs used a 60-second `constant-vus` scenario, a 0.5-second
sleep between iterations, and a 10-second graceful-stop period.

| Scenario | RUN_ID | Virtual users | Duration | Sleep |
|---|---|---:|---:|---:|
| Standard | `write-3vus-20261125-001` | 3 | 60s | 0.5s |
| Higher concurrency | `write-10vus-20261125-001` | 10 | 60s | 0.5s |

The script requires an explicit `RUN_ID`, validates its allowed characters
and length, and includes the run identifier, VU ID, and scenario iteration
in generated village names. Create and update requests are measured
separately using the `villages-create` and `villages-update` endpoint tags.

The configured acceptance thresholds were:

| Metric | Threshold |
|---|---|
| Overall HTTP request average | < 750 ms |
| Overall HTTP request P95 | < 1,500 ms |
| Village-create average | < 750 ms |
| Village-create P95 | < 1,500 ms |
| Village-update average | < 750 ms |
| Village-update P95 | < 1,500 ms |
| HTTP request failure rate | 0 |
| Genuine application error rate | 0 |
| HTTP 429 rate | 0 |
| Check success rate | 1 |
| Successful creates | Count > 0 |
| Successful updates | Count > 0 |

#### Benchmark Results

| Metric | 3 VUs | 10 VUs |
|---|---:|---:|
| Successful creates | 321 | 1,057 |
| Successful updates | 321 | 1,057 |
| HTTP requests reported by k6 | 643 | 2,115 |
| HTTP request rate reported by k6 | 10.58 req/s | 34.82 req/s |
| Completed iterations | 321 | 1,057 |
| Iteration rate | 5.28 iter/s | 17.40 iter/s |
| Overall average latency | 32.08 ms | 34.06 ms |
| Overall P95 latency | 50.53 ms | 65.74 ms |
| Create average latency | 33.53 ms | 34.37 ms |
| Create P95 latency | 48.79 ms | 64.32 ms |
| Update average latency | 29.95 ms | 33.55 ms |
| Update P95 latency | 48.87 ms | 66.46 ms |
| HTTP failure rate | 0% | 0% |
| Genuine application error rate | 0% | 0% |
| HTTP 429 rate | 0% | 0% |
| Check success rate | 100% | 100% |

All configured thresholds passed in both runs. The HTTP request totals are
the aggregate `http_reqs` metric reported by k6; successful create and update
counts are reported separately above.

#### Database and Audit-Log Reconciliation

The benchmark output was reconciled against the isolated PostgreSQL
database. For the 3-VU run, the database contained 321 uniquely named
villages, each with the expected update, and 321 CREATE plus 321 UPDATE
audit records attributed to `k6-editor@example.test`.

For the 10-VU run, the database contained 1,057 uniquely named villages,
each with the expected update, and 1,057 CREATE plus 1,057 UPDATE audit
records attributed to `k6-editor@example.test`.

The cleanup script was first executed in dry-run mode for each run. The
reported targets and dependent audit-record counts matched the database
reconciliation. Cleanup was then applied with an explicit database-target
guard, matching `RUN_ID`, and matching `CONFIRM_CLEANUP` value.

Final database verification confirmed:

- 50,000 baseline villages remained.
- 50,000 alternative names remained.
- No villages with a `K6_PERF_WRITE:` marker remained.
- No audit records remained in the isolated performance database.

The cleanup operations therefore removed the generated benchmark records
without reducing the baseline village or alternative-name dataset.

#### Retained Evidence

The sanitized k6 JSON summaries are retained at:

- `load-tests/results/write-load/write-3vus-20261125-001.json`
- `load-tests/results/write-load/write-10vus-20261125-001.json`

The summaries were checked to confirm that `setup_data` was absent and
that the inspected JWT pattern was not present. The result files retain
the run configuration, metrics, root group, and k6 state.

#### Interpretation, Limitations, and Conclusion

The higher-concurrency run completed more successful create-and-update
iterations during the same nominal duration and showed a modest increase
in average and P95 latency. Both tested workloads completed without
recorded HTTP failures, genuine application errors, or rate limiting,
and all configured thresholds passed.

These measurements describe only the two tested concurrency levels and
the isolated local performance environment. They do not establish
production capacity, behavior at higher concurrency, or performance on
different infrastructure or datasets. The workload is a closed-loop k6
scenario, so achieved throughput depends on response times and the
configured sleep interval. The aggregate HTTP request metric should not
be interpreted as a production arrival-rate capacity measurement.

The results do not identify a confirmed database or application bottleneck.
Further testing would be required to characterize behavior beyond 10 VUs
or under an open-loop arrival-rate workload.

This authenticated create-and-update workload is materially different
from the historical create-only write scenario in Section 2. Its results
must not be directly compared with that historical scenario without
accounting for the different operation mix, duration, dataset, and test
conditions.

The two official authenticated write-load runs passed their configured
acceptance thresholds, their generated records were reconciled and
cleaned, and their sanitized JSON summaries were retained. Docker clean
deployment verification and locally reproduced supplementary SQL
execution-plan evidence remain separate assignment requirements.

### 11.15 Independent Local SQL Execution-Plan Verification — November 25, 2026

#### Environment and Methodology

The supplementary SQL-level investigation was independently repeated in the project's local PostgreSQL 17.11 environment.

An isolated database named `qaryati_sql_plan_test` was created from the existing performance database, containing 50,000 villages and 50,000 alternative names.

Four configurations were evaluated:

- Baseline OR EXISTS query without trigram indexes.
- Baseline OR EXISTS query with trigram indexes.
- Two-branch UNION query without trigram indexes.
- Two-branch UNION query with trigram indexes.

Each configuration was tested using selective, medium, and broad search terms. Five measured executions were performed per scenario after warm-up, producing 60 measured execution plans.

The benchmark used `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)` and retained the existing materialized CTE, exact totals, sorting, and pagination.

#### Local Benchmark Results

Median SQL execution times:

| Configuration | Selective (ms) | Medium (ms) | Broad (ms) |
|---|---:|---:|---:|
| Baseline without indexes | 412.588 | 194.852 | 175.481 |
| Baseline with indexes | 153.828 | 133.116 | 193.812 |
| UNION without indexes | 303.537 | 193.851 | 226.016 |
| UNION with indexes | 122.242 | 99.887 | 146.749 |

Compared with the indexed baseline, the indexed UNION query reduced median execution time by approximately:

- Selective search: 20.53%.
- Medium-selectivity search: 24.96%.
- Broad search: 24.28%.

#### Execution-Plan Observations

The representative selective-search plans returned 11 matching rows in both configurations.

The baseline estimated 25,005 matching rows, while the optimized UNION query estimated 15 rows.

Both representative plans used a sequential scan on the villages table and a bitmap index scan on `idx_alternative_names_name_trgm`.

The results do not demonstrate that all three trigram indexes were used in every execution.

UTF-8 validation confirmed that the Arabic search term was correctly represented. An independent SQL count returned 11 matching Arabic village names.

#### Evidence and Database Safety

The benchmark script is located at:

`load-tests/sql/benchmark-plans.ps1`

The generated evidence is located under:

`load-tests/results/sql-plans/`

The evidence consists of 60 JSON execution plans, individual execution-time measurements, and a summary CSV.

Index removal was restricted to the isolated SQL-plan database. All three trigram indexes were subsequently verified in both the original performance database and the isolated copy.

#### Interpretation and Limitations

The indexed UNION configuration achieved the lowest median execution time in all three locally tested search scenarios.

However, execution times varied between repetitions. Without trigram indexes, the UNION query did not consistently outperform the baseline.

The local measurements support the optimization direction but do not reproduce the exact numerical improvements reported in Section 11.13.

The experiment used SQL literals, a fixed index-configuration order, and warmed database execution. It does not establish production performance or equivalent HTTP-level improvements.

The previously reported AI-assisted SQL measurements remain historical supplementary evidence. This section provides independently executed local evidence.

### 11.16 Clean Docker Deployment Verification — November 25, 2026

A clean deployment was verified using the isolated Docker Compose project `qaryati-release-check` and a newly created PostgreSQL database named `qaryati_release_test`.

The standard `docker-compose.yml` configuration was used without the performance-testing override.

#### Verification Results

| Verification | Observed result |
|---|---|
| Backend and frontend image builds | Successful |
| New PostgreSQL volume | Created |
| PostgreSQL health check | Healthy |
| Backend health check | Healthy |
| Frontend container | Running |
| Database migrations | 15 of 15 applied |
| Trigram indexes | 3 of 3 present |
| Backend health endpoint | HTTP 200 |
| Database connectivity | Up |
| Frontend HTTP endpoint | HTTP 200 |
| Configured CORS origin | Verified in response headers |
| Rate-limit configuration | 100 requests per 60 seconds |
| Rate-limit enforcement | 100 HTTP 200 and 10 HTTP 429 responses |
| Rate-limit recovery | HTTP 200 after waiting 65 seconds |

The backend was accessible through port 3002, the frontend through port 5174, and PostgreSQL through port 5435.

The rate-limit verification issued 110 sequential requests to the backend health endpoint. The observed responses confirmed enforcement of the configured limit and recovery after the rate-limit window.

#### Conclusion and Scope

The clean Docker deployment, automatic database migrations, service health checks, frontend HTTP availability, and rate-limit behavior were successfully verified in the isolated local environment.

This verification does not establish complete frontend functionality, production capacity, or production security hardening.

Production controls documented in the deployment guide remain recommendations unless separately implemented and verified.

### 11.17 Final Repository Verification — November 25, 2026

Final repository verification was performed on the `perf/write-load-deployment-verification` branch.

| Verification | Result |
|---|---|
| Backend build | Passed |
| Frontend build | Passed |
| Backend lint | Passed |
| Frontend lint | Passed |
| TypeScript compilation check | Passed without errors |
| Backend unit test suites | 28/28 passed |
| Backend unit tests | 247/247 passed |
| Backend E2E test suites | 12/12 passed |
| Backend E2E tests | 200/200 passed |
| Total test suites | 40/40 passed |
| Total tests | 447/447 passed |

The E2E tests were executed sequentially using a dedicated PostgreSQL database named `qaryati_audit_test`, hosted within the isolated release-check environment.

All 15 migrations were successfully applied before testing. The database contained the three required application roles and all 16 governorates.

The E2E tests completed in 30.799 seconds, and the unit tests completed in 30.665 seconds.

No failed tests or TypeScript compilation errors were reported during the final verification.

These results supersede the earlier functional verification counts and TypeScript error observations for the current branch.

The successful local verification supports release readiness for team review. It does not establish production security hardening, production capacity, or complete frontend functional coverage.
