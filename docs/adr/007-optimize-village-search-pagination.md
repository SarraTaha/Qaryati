# ADR 007 — Optimize Village Search and Pagination

- **Status:** Proposed — implementation under evaluation
- **Date:** 2026-10-31
- **Decision owners:** Student Four, subject to team review

## Context

The Qaryati villages API supports searching Arabic, English, and alternative village names, with governorate filtering, validated sorting, and paginated results.

The original `VillagesService.findAll()` implementation performs two database operations: one to calculate the total number of matching villages and another to retrieve the requested page.

For searches using `ILIKE '%term%'`, these operations may repeat filtering across village and alternative-name records.

The performance investigation used an isolated PostgreSQL 17 database containing approximately 5,000 seeded villages and 5,000 alternative names.

Database execution plans showed that selective searches could scan the full dataset. This motivated evaluating whether counting and pagination could reuse a single filtered result set.

## Decision

Evaluate a search-specific optimization using a PostgreSQL `MATERIALIZED` common table expression (CTE).

The implementation:

- Filters matching villages once within a materialized CTE.
- Reuses the filtered set to calculate the total count and retrieve the requested page.
- Uses `LEFT JOIN LATERAL` to preserve the total count when a requested page contains no rows.
- Preserves the existing API response structure, filtering, sorting, search escaping, and alternative-name matching.
- Retains the existing TypeORM query-builder implementation for requests without a search term.

The optimization is implemented experimentally and remains subject to team review and additional performance verification before final acceptance.

## Alternatives Considered

### 1. Keep the original two-query approach

**Advantages:** Simple, maintainable, already tested, and compatible with the ORM query builder.

**Disadvantages:** May repeat expensive search filtering to calculate both the count and the requested page.

### 2. Use `COUNT(*) OVER()`

**Advantages:** Can return page rows and the total count through one SQL query.

**Disadvantages:** When the requested page is empty, no row is returned to carry `total_count`, so the existing pagination response cannot be preserved without additional handling.

### 3. Disable PostgreSQL JIT

A diagnostic query initially showed significant JIT overhead. However, a later representative query did not invoke JIT under the configured `jit_above_cost` threshold.

Therefore, globally disabling JIT was not justified.

### 4. Add a GIN trigram index

An experimental trigram index improved one selective query when its use was forced, but the PostgreSQL planner did not select it automatically for the representative workload.

Common-name search performance did not show a meaningful improvement. The index was removed.

### 5. Increase the database connection pool

The collected diagnostics did not establish connection-pool exhaustion. Increasing the pool without supporting evidence could add database resource pressure.

## Evidence

An initial controlled PostgreSQL experiment using five executions per method reported:

| SQL strategy | Mean execution time | Median execution time |
|---|---:|---:|
| Original count plus page | 18.75 ms | 17.33 ms |
| `COUNT(*) OVER()` | 7.98 ms | 7.91 ms |

These measurements supported investigating query consolidation, but the window-function approach was not selected because of the empty-page limitation.

A separate execution of the materialized-CTE/LATERAL approach reported approximately 10.67 ms. This was a single diagnostic execution, not a repeated comparison.

Application-level performance was evaluated using three alternating pairs of k6 runs on October 31, 2026, comparing the original and experimental implementations.

All six runs used the same isolated performance database containing 5,000 villages and 5,000 alternative names, the same read workload, 10 virtual users, and a 60-second duration.

The following values are medians of the three per-run measurements for each implementation:

| Metric | Original implementation | Experimental optimization | Observed change |
|---|---:|---:|---:|
| Overall average latency | 31.37 ms | 27.05 ms | 13.8% lower |
| Overall P95 latency | 53.43 ms | 56.13 ms | 5.1% higher |
| Search average latency | 36.85 ms | 34.36 ms | 6.8% lower |
| Search P95 latency | 55.38 ms | 62.15 ms | 12.2% higher |
| Throughput | 101.03 req/s | 105.31 req/s | 4.2% higher |
| Genuine application errors | 0% | 0% | No change |
| HTTP 429 rate | 0% | 0% | No change |

All six runs passed their configured checks.

Although median average search latency decreased, search P95 latency increased, and individual runs showed inconsistent outcomes. Unchanged endpoints also exhibited performance variation, suggesting that runtime conditions may have influenced the measurements.

Consequently, these experiments do not establish a consistent or causal performance advantage for the materialized-CTE approach.

The implementation remains experimental. Team review and further representative benchmarking are required before deciding whether to accept this optimization for production.

Detailed per-run results and methodological limitations are documented in `docs/performance-report.md`.

## Consequences

### Positive

- Provides a focused optimization candidate for search-heavy workloads.
- Preserves total-count metadata when requested pages are empty.
- Avoids introducing an index that did not demonstrate representative planner benefits.
- Keeps the existing non-search query behavior unchanged.

### Negative and Risks

- Introduces PostgreSQL-specific raw SQL and additional query complexity.
- Materialized CTEs may prevent some planner optimizations.
- Materialization can increase memory or temporary-storage usage for large result sets.
- Maintaining raw SQL alongside ORM entities requires additional attention to schema changes and response mapping.
- Performance benefits may depend on search selectivity, dataset size, page position, and workload.

## Verification and Acceptance Criteria

### Completed Verification

The experimental implementation has completed the following checks:

- Backend application build: passed.
- Workspace ESLint: passed.
- Backend unit tests: 247 passed across 28 suites in the previously recorded full run.
- Backend E2E tests: 193 passed across 12 suites in the previously recorded sequential full run.
- Village-service unit tests: 41 passed, including tests for optimized search results and empty-page total-count preservation.
- Village E2E verification: 85 tests passed, including seven new parity scenarios comparing the optimized API response against the original TypeORM query behavior.
- Parity scenarios covered Arabic and English names, alternative names, common search terms, governorate filtering, out-of-range pagination, and searches with no matches.
- Six alternating k6 read measurements completed: three original runs and three optimized runs, with 100% passing checks and no recorded application errors or HTTP 429 responses.

### Outstanding Issues

- TypeScript checking of test sources still reports 20 errors across seven existing teammate test files. These require separate review without changing unrelated team contributions.
- The repeated k6 measurements showed mixed performance results, including higher median P95 search latency for the optimized implementation.
- The current evidence does not establish a consistent performance advantage under the tested workload.

### Final Acceptance Criteria

Before adopting the optimization for production, the team should:

- Review the additional SQL complexity and PostgreSQL-specific implementation.
- Evaluate further representative workloads, larger datasets, and longer controlled measurements.
- Confirm that the performance benefit justifies maintaining the custom SQL implementation.
- Resolve or explicitly track outstanding repository-level verification issues.

If a meaningful and reproducible benefit cannot be demonstrated, the team should consider retaining or restoring the simpler original TypeORM implementation.

**Decision status remains Proposed until team review and acceptance.**

## References

- `docs/performance-baseline.md`
- `docs/performance-report.md`
- `load-tests/README.md`
- `backend/src/villages/villages.service.ts`
- `backend/src/villages/villages.service.spec.ts`