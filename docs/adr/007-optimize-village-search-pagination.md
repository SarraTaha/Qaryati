
# ADR 007 — Optimize Village Search and Pagination

- **Status:** Proposed for acceptance — performance and functional verification completed
- **Date:** 2026-10-31
- **Last updated:** 2026-11-25
- **Decision owners:** Student Four, subject to team review

## Context

The Qaryati villages API supports searching Arabic, English,
and alternative village names, with governorate filtering,
validated sorting, and paginated results.

The original TypeORM implementation performs separate database
operations for counting matching villages and retrieving the
requested page.

An earlier optimization introduced a materialized CTE to reuse
the filtered result set for counting and pagination.

Initial benchmarks using 5,000 villages demonstrated functional
correctness but produced mixed performance results, particularly
for search P95 latency.

A subsequent investigation used a larger synthetic dataset
containing 50,000 villages and 50,000 alternative names.

The investigation focused on improving selective substring
searches while preserving existing API behavior.

## Decision

Retain the materialized CTE and LEFT JOIN LATERAL pagination
strategy, and restructure the search into two UNION branches
supported by PostgreSQL GIN trigram indexes.

The first branch matches Arabic and English canonical village
names. The second branch matches alternative names and joins
them to their corresponding villages.

UNION eliminates duplicate village records when multiple
search conditions match the same village.

The implementation:

- Preserves exact total counts and pagination metadata.
- Preserves totals for empty and out-of-range pages.
- Applies governorate filtering to both UNION branches.
- Preserves parameterized search and literal wildcard escaping.
- Preserves validated and deterministic sorting.
- Retains the existing TypeORM implementation for requests
  without a search term.

Introduce an additive TypeORM migration enabling pg_trgm
and creating three GIN trigram indexes.

The implementation is recommended for acceptance based on
the latest controlled benchmarks and functional verification.

Final acceptance remains subject to team review.

## Alternatives Considered

### 1. Original TypeORM two-query approach

Advantages:

- Simple and maintainable.
- Compatible with the ORM query builder.

Disadvantages:

- May repeat expensive search filtering when counting
  matching records and retrieving the requested page.

### 2. COUNT(*) OVER()

Advantages:

- Can retrieve page rows and the total count in one query.

Disadvantages:

- Empty pages return no row carrying the total count.
- Additional handling is required to preserve the API contract.

An earlier SQL experiment reported median execution times of
17.33 ms for the original approach and 7.91 ms for the
window-function approach.

Despite the improvement, the empty-page limitation prevented
its adoption.

### 3. Materialized CTE with OR and EXISTS

Advantages:

- Reuses filtered matches for counting and pagination.
- Preserves total counts for empty pages.
- Avoids duplicate villages through EXISTS.

Disadvantages:

- Combining canonical-name conditions with a correlated
  alternative-name subquery may limit efficient index usage.
- Selective searches can remain expensive on larger datasets.

This implementation served as the baseline for the latest
controlled comparison.

### 4. Two-branch UNION with GIN trigram indexes

Advantages:

- Separates canonical-name and alternative-name matching.
- Supports index-assisted substring searches.
- Eliminates duplicate villages.
- Demonstrated substantial selective and medium-selectivity
  search improvements in the latest benchmark.

Disadvantages:

- Introduces additional PostgreSQL-specific SQL complexity.
- UNION deduplication and exact counting may remain expensive
  for broad searches.
- GIN indexes introduce storage and write-maintenance costs.

This is the selected implementation.

### 5. Globally disable PostgreSQL JIT

An earlier diagnostic query exhibited substantial JIT overhead.

However, subsequent representative queries did not consistently
invoke JIT under the configured threshold.

Globally disabling JIT was therefore not adopted.

### 6. Increase the database connection pool

The collected diagnostics did not establish connection-pool
exhaustion.

Increasing the pool without supporting evidence could add
unnecessary database resource pressure.

No arbitrary pool-size increase was adopted.

## Evidence

### Historical investigation

The October 31, 2026 comparison used 5,000 villages,
5,000 alternative names, 10 virtual users and three
alternating pairs of 60-second k6 runs.

| Metric | Original | Experimental CTE |
|---|---:|---:|
| Overall average latency | 31.37 ms | 27.05 ms |
| Overall P95 latency | 53.43 ms | 56.13 ms |
| Search average latency | 36.85 ms | 34.36 ms |
| Search P95 latency | 55.38 ms | 62.15 ms |
| Throughput | 101.03 req/s | 105.31 req/s |

The results were mixed and did not establish a consistent
performance advantage.

An earlier trigram-index experiment also failed to demonstrate
sufficient representative benefits at the smaller dataset size.

These findings motivated further controlled investigation.

### Latest controlled comparison

On November 24, 2026, the baseline OR/EXISTS implementation
and the optimized two-branch UNION implementation were
compared using:

- PostgreSQL 17.
- 50,000 villages and 50,000 alternative names.
- Grafana k6 v2.3.0.
- 10 virtual users.
- Five measured runs per implementation.
- Two minutes per measured run.
- A 30-second warm-up before each measured run.
- Alternating baseline and optimized execution order.
- Identical workloads and experimental trigram indexes.
- Updated PostgreSQL table statistics.

The workload includes village listing, broad search,
medium-selectivity search, selective search and village details.

The following results are medians of five per-run measurements
for each implementation.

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

All ten measured runs passed their configured thresholds
and checks, with zero genuine application errors, HTTP
failures or HTTP 429 responses.

Both implementations used identical experimental trigram
indexes. The HTTP comparison therefore measures the effect
of query restructuring in an indexed environment rather
than the independent contribution of the indexes.

Detailed results and methodological limitations are documented
in Section 11 of docs/performance-report.md.


### Supplementary SQL-Level Analysis — AI-Assisted Review

An AI-assisted repository review (Claude) on November 24, 2026,
reported additional EXPLAIN ANALYZE measurements using PostgreSQL 16
in a separate sandbox environment and the project's existing
50,000-village and 50,000-alternative-name dataset generation process.

| Query and index configuration | Selective | Medium | Broad |
|---|---:|---:|---:|
| Previous query without trigram indexes | 94 ms | 108 ms | 81 ms |
| Previous query with trigram indexes | 75 ms | 74 ms | 85 ms |
| Two-branch UNION without trigram indexes | 72 ms | 77 ms | 115 ms |
| Two-branch UNION with trigram indexes | 2.4 ms | 3.6 ms | 78 ms |

These reported medians of five runs per configuration suggest
that query restructuring and trigram indexing work together
to improve selective and medium-selectivity search performance.

The measurements are supplementary SQL-level evidence reported
through an AI-assisted review, not a replacement for the project's
locally executed PostgreSQL 17 HTTP benchmarks.

Raw execution plans from the original AI-assisted PostgreSQL 16 investigation are not retained in the repository. Those exact measurements have not been independently reproduced.

However, the project team subsequently completed an independent local PostgreSQL 17 SQL execution-plan investigation on November 25, 2026, with raw execution plans and CSV summaries retained in the repository.

The primary evidence supporting this decision remains the
controlled HTTP benchmarks, locally executed functional tests,
and migration verification.

See Section 11.13 of `docs/performance-report.md` for
the review environment, evidence provenance and limitations.

### Independent Local SQL Execution-Plan Verification — November 25, 2026

An independent SQL-level investigation was completed using PostgreSQL 17.11 and an isolated database named `qaryati_sql_plan_test`, containing 50,000 villages and 50,000 alternative names.

The investigation compared the baseline OR/EXISTS query and the optimized two-branch UNION query, both with and without trigram indexes.

Each configuration was evaluated using selective, medium-selectivity, and broad search terms, with five measured executions per scenario, producing 60 execution plans.

| Query and index configuration | Selective | Medium | Broad |
|---|---:|---:|---:|
| Baseline without trigram indexes | 412.588 ms | 194.852 ms | 175.481 ms |
| Baseline with trigram indexes | 153.828 ms | 133.116 ms | 193.812 ms |
| Two-branch UNION without trigram indexes | 303.537 ms | 193.851 ms | 226.016 ms |
| Two-branch UNION with trigram indexes | 122.242 ms | 99.887 ms | 146.749 ms |

Compared with the indexed baseline, the indexed UNION implementation reduced median execution time by approximately:

- 20.5% for selective searches.
- 25.0% for medium-selectivity searches.
- 24.3% for broad searches.

The indexed UNION implementation achieved the lowest median execution time across all three tested scenarios.

Representative selective execution plans showed sequential scans on the villages table and bitmap index scans using the alternative-name trigram index. Therefore, the results do not establish that every trigram index was used by every query.

The independent local results support retention of the selected implementation but do not reproduce the exact execution times reported by the earlier PostgreSQL 16 AI-assisted investigation.

All three trigram indexes were restored and verified after testing. The original performance database was preserved.

Evidence:

- `load-tests/sql/benchmark-plans.ps1`
- `load-tests/results/sql-plans/`
- `load-tests/results/sql-plans/execution-times.csv`
- `load-tests/results/sql-plans/summary.csv`
- Section 11.15 of `docs/performance-report.md`

These measurements remain limited to the tested synthetic dataset and local environment.

## Database Migration

The following additive migration introduces the required
PostgreSQL extension and indexes:

`1761640000000-add-village-trigram-indexes.ts`

The migration creates:

- `idx_villages_name_ar_trgm`
- `idx_villages_name_en_trgm`
- `idx_alternative_names_name_trgm`

All three indexes use GIN with gin_trgm_ops.

The migration was successfully applied to the isolated
qaryati_audit_test database, and all three indexes were
confirmed through PostgreSQL catalog inspection.

The rollback removes the three indexes while retaining
the shared pg_trgm extension.

Existing historical migrations remain unchanged.

The formal migration was not applied to the performance
database because equivalent experimental indexes were
already present.

## Consequences

### Positive

- Substantially lower selective search latency.
- Substantially lower medium-selectivity search latency.
- Higher overall throughput in the measured workload.
- Lower median overall average latency.
- Preserved pagination and search semantics.
- No observed application errors in the measured runs.
- Existing non-search query behavior remains unchanged.
- Database indexes are managed through an additive migration.

### Negative and Risks

- Increased PostgreSQL-specific SQL complexity.
- Additional maintenance requirements for raw SQL.
- Materialization and UNION may increase memory or
  temporary-storage requirements.
- Exact total counts remain potentially expensive.
- Broad searches benefit less than selective searches.
- Optimized runs 04 and 05 exhibited a system-wide increase
  in latency across all measured endpoints compared with
  optimized runs 01-03.
- Broad search P95 exceeded the corresponding baseline by
  more than 10% in those two runs. However, the slowdown
  was not isolated to search endpoints, and its cause
  remains unexplained.
- All ten measured runs are retained without excluding
  unfavorable results.
- Village listing and detail latency increased in the
  median comparison. Detail latency was also slightly
  higher during optimized runs 01-03.
- Overall median P95 satisfied the no-regression criterion,
  but overlapping run ranges do not establish a reliable
  P95 improvement.
- Latency reduction and throughput improvement are related
  outcomes of the closed-loop workload rather than
  independent performance gains.
- Aggregate latency improvements depend on the tested
  workload mix and may differ under production traffic.
- Higher achieved throughput may influence unchanged
  endpoints, but causality has not been established.
- Search terms shorter than three characters may not
  benefit from trigram indexing.
- GIN indexes introduce unmeasured write-maintenance
  and storage costs.
- Index creation may affect concurrent writes during deployment.
- Production migration permissions require verification.
- Results are limited to a synthetic dataset, one local
  environment and one concurrency level.


## Verification and Acceptance Criteria

### Historical Verification

Previously recorded verification includes:

- Backend application build: passed.
- Workspace ESLint: passed.
- Backend unit tests: 247 passed across 28 suites.
- Backend E2E tests: 193 passed across 12 suites
  in a sequential run.
- Village-service unit tests: 41 passed.

These historical results do not replace verification
of the latest implementation.

### Latest Verification

| Verification | Result |
|---|---|
| Controlled k6 benchmark runs | 10/10 passed |
| Village E2E tests before migration | 85/85 passed |
| Additive trigram-index migration | Passed |
| PostgreSQL index verification | 3/3 confirmed |
| Village E2E tests after migration | 85/85 passed |
| Backend application build | Passed |
| ESLint for modified backend files | Passed |
| Village-service unit tests | 41/41 passed |
| Git whitespace validation for tracked and staged changes | Passed |
| k6 JSON benchmark evidence | 10/10 files retained under `load-tests/results/trigram-search/` |

Functional verification covers Arabic and English search,
alternative names, duplicate prevention, governorate filtering,
sorting, pagination, out-of-range pages, empty results,
SQL injection payload handling and literal wildcard handling.

### Performance Acceptance Criteria

| Criterion | Result |
|---|---|
| Selective average latency improves by at least 30% | Passed |
| Selective P95 latency improves by at least 30% | Passed |
| Medium median latency does not regress by more than 10% | Passed |
| Broad median latency does not regress by more than 10% | Passed |
| Overall median P95 does not regress | Passed — run ranges overlap; improvement not established |
| No genuine application errors | Passed |
| No HTTP 429 responses | Passed |
| All configured k6 thresholds pass | Passed |

The latest implementation satisfies the defined
median-based performance acceptance criteria.

### Outstanding Issues

Completed release verification:

- Authenticated write-load verification using 3 and 10 virtual users.
- Independent local SQL execution-plan verification with 60 measured executions.
- Clean Docker deployment and successful application of all 15 migrations.
- Backend and frontend build and lint verification.
- Full backend TypeScript checking without reported errors.
- All 247 unit tests and 200 E2E tests passed.
- Docker-based functional smoke tests covering authentication, role-based authorization, village creation, and Arabic and English village search completed successfully. Results and verification scope are documented in the [Deployment and Operations Guide](../deployment.md).

Remaining acceptance requirements:

- Obtain team review and final acceptance.

Optional future investigations:

- Quantify index storage and write-maintenance costs.
- Investigate listing and detail latency regressions.
- Investigate the system-wide slowdown observed in
  optimized runs 04 and 05.
- Evaluate ID-only UNION deduplication if further
  broad-search optimization becomes necessary.

These optional investigations do not block retention
of the current optimization.

## Decision Outcome

The two-branch UNION implementation and additive trigram-index
migration are recommended for retention.

The recommendation is primarily supported by the project's
controlled HTTP benchmarks demonstrating substantial selective
and medium-selectivity search improvements, successful functional
verification, and migration verification.

The independent local PostgreSQL 17 SQL execution-plan investigation provides additional supporting evidence for retaining the indexed UNION implementation.

The earlier AI-assisted PostgreSQL 16 findings remain supplementary historical evidence, subject to their documented provenance and reproducibility limitations.

The measured overall average latency reduction and throughput
increase are related outcomes of the tested closed-loop
workload and should not be generalized to all traffic patterns.

The overall median P95 no-regression criterion was satisfied,
but a reliable P95 improvement has not been established.

The measured regressions and remaining limitations are
explicitly acknowledged.

The decision remains proposed for acceptance until the
team completes its review.

## References

- `docs/performance-baseline.md`
- `docs/performance-report.md`
- `load-tests/README.md`
- `load-tests/villages-read.js`
- `load-tests/results/trigram-search/`
- `backend/src/villages/villages.service.ts`
- `backend/src/villages/villages.service.spec.ts`
- `backend/test/villages.e2e-spec.ts`
- `backend/src/database/migrations/1761640000000-add-village-trigram-indexes.ts`
