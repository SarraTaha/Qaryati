# Qaryati — Final Release Verification Report

**Verification date:** 2026-11-26
**Branch:** `release/final-quality-verification`
**Integrated develop baseline:** `d0609f13269e0f3e3952ef85df64c67713b43a1e`
**CI fix commit:** `68e8e89ce06c36374eec7c196411cbe24a20c3d6`
**Release status:** In progress — not approved for main

## Environment

- Windows / PowerShell
- Node.js v24.22.0
- pnpm 11.25.0
- PostgreSQL 17 in Docker, port 5433
- Isolated test database: `qaryati_audit_test`

## Verified Checks

| Check | Result |
|---|---|
| Frozen dependency installation | PASS |
| Backend build | PASS |
| TypeScript type checking | PASS |
| ESLint | PASS |
| Unit tests | PASS — 28 suites, 247 tests; 0 failed, 0 skipped |
| E2E tests | PASS — 12 suites, 200 tests |
| PostgreSQL health | PASS |
| Database migrations | PASS — all 15 applied |
| Trigram migration rollback | PASS |
| Trigram migration reapplication | PASS |
| Three trigram indexes restored | PASS |
| GitHub Actions quality check | PASS — Run #63, PR #27 |

## E2E Evidence

Command executed from `backend` with `DATABASE_NAME=qaryati_audit_test`:

`pnpm.cmd exec jest --config test/jest-e2e.json --runInBand --testTimeout=30000`

Observed result:

- Test suites: 12 passed / 12 total
- Tests: 200 passed / 200 total
- Snapshots: 0
- Duration: 21.886 seconds

## Migration Evidence

Migration: `AddVillageTrigramIndexes1761640000000`

1. Three trigram indexes were present.
2. Migration rollback succeeded.
3. Index query returned 0 rows.
4. Migration reapplication succeeded.
5. All three indexes were restored.

Indexes:

- `idx_villages_name_ar_trgm`
- `idx_villages_name_en_trgm`
- `idx_alternative_names_name_trgm`

Fresh-database verification: PASS. All 15 migrations were applied to the isolated qaryati_release_fresh_verify database. All three trigram indexes were confirmed present.

## CI Correction

Updated `.github/workflows/ci.yml` to run E2E tests sequentially:

`pnpm --dir backend test:e2e --runInBand --testTimeout=30000`

Commit: `68e8e89ce06c36374eec7c196411cbe24a20c3d6`

The Pull Request quality check succeeded (Run #63, PR #27). Evidence: https://github.com/SarraTaha/Qaryati/actions/runs/45835181317 . The CI run commit SHA still requires confirmation.

## Completed Verification

- 247 unit tests and 200 E2E tests passed.
- All 15 migrations applied successfully to a fresh isolated database.
- Migration rollback and reapplication verified.
- All three trigram indexes verified.
- Docker backend, frontend, and PostgreSQL services started successfully.
- Functional test evidence mapped in this report.
- ADR 007 accepted by the team.
- Historical benchmark JWT values redacted; future k6 summary output sanitized.
- Git contribution and integration evidence documented.

## Remaining Verification

- Verify the latest GitHub CI commit SHA and PR review approvals.
- API-Dog evidence cross-referenced in docs/api/README.md.
- Original Fall 2026 project specification reviewed; requirement-to-evidence checklist recorded in docs/academic-requirements.md.
- Complete final documentation and Definition of Done review.
- Complete approved develop-to-main release, tag, notes, and ZIP.
- Historical JWT findings remain in Git history; residual risk acceptance is documented.

## Release Assessment

Automated quality checks and the tested migration rollback/reapplication succeeded.

The final release remains pending additional checks and team approval. No production-readiness or full academic-compliance claim is made.

## Known Limitations

Automated test results do not replace manual acceptance checks. Historical performance results and their limitations must be preserved. Trigram index verification does not establish universal endpoint performance improvement.
## Security Scan Findings

**Status:** Team-reviewed; technical token invalidation not independently verified.

Gitleaks 8.30.1 scanned 61 commits and identified 10 potential JWT findings.

- Location: `load-tests/results/trigram-search/`
- Source commit: `028952cbbc3756a6809784298476d4c5c9ff2dae`
- Finding type: `jwt`
- Number of findings: 10
- Whether the tokens remain valid: Team reports tokens are invalid; not independently verified
- Whether the tokens belong exclusively to a test environment: Team confirms test-only tokens; not independently verified

The team has been notified.

No repository files, benchmark evidence, or Git history were removed or rewritten.

**Required follow-up:** Confirm the tokens' origin and validity. Revoke affected credentials or rotate signing keys if necessary, then document the resolution.

A successful secret scan cannot be claimed until these findings are reviewed.
### Docker Deployment Verification - 2026-11-26
- Docker Compose configuration: PASS.
- Backend and frontend images: Built successfully.
- PostgreSQL: Up (healthy), port 5433.
- Backend: Up (healthy), port 3000.
- Frontend: Up, port 5173.
- API smoke test: HTTP 401 Unauthorized on protected /api/v1/villages (expected without authentication).


### Historical JWT Investigation and Remediation

- All 10 findings were associated with the isolated k6 test account `k6-editor@example.test`.
- The JWT claims indicate a lifetime of 900 seconds (15 minutes).
- All 10 tokens expired on November 24, 2026, according to their `exp` claims.
- The JWT strategy enforces expiration (`ignoreExpiration: false`).
- JWT signatures were not independently verified.
- Token values were redacted from all 10 tracked benchmark JSON files.
- The original benchmark metrics and thresholds were preserved.
- `load-tests/villages-read.js` now uses `handleSummary()` to exclude `setup_data` from its generated reports.
- Historical Git commits were preserved; no history rewriting was performed.
- Residual security risk acceptance is recorded below.
### Security Risk Acceptance
The team security owner or lead explicitly accepted the residual risk associated with the 10 historical JWT findings. The team reports these tokens are test-only and invalid; their invalidation was not independently verified. Findings remain documented for traceability.

## Functional Evidence Mapping

| Requirement | Existing evidence |
|---|---|
| Authentication and refresh-token rotation | `backend/test/auth.e2e-spec.ts`, login, protected profile, token rotation and logout test |
| RBAC | `backend/test/auth.e2e-spec.ts`, admin authorization; `backend/src/auth/roles.guard.spec.ts` |
| Arabic and English search | `backend/test/villages.e2e-spec.ts`, Arabic and English village-name searches |
| Filtering and pagination | `backend/test/villages.e2e-spec.ts`, governorate filtering, page boundaries, sorting |
| Audit logging | `backend/test/domain-audit.e2e-spec.ts`, CREATE/UPDATE actor and values |
| Validation and errors | `backend/test/auth.e2e-spec.ts`, password and duplicate-email cases; `backend/test/villages.e2e-spec.ts`, 401/403/404/422 cases |
| Database constraints | `backend/test/villages.e2e-spec.ts`, duplicate alternative-name conflict; `backend/test/auth.e2e-spec.ts`, concurrent duplicate registration |

Evidence: 247 unit tests and 200 E2E tests passed during release verification. API-Dog verification evidence is documented in docs/api/README.md.
