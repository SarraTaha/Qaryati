# Academic Requirements Verification

Source: Qaryati — Advanced Software Engineering, Fall 2026,
Dr. Amjad AbuHassan. Deadline: 2026-12-01.

| Mandatory requirement | Repository evidence | Verification status |
|---|---|---|
| Structured village identity, names, governorates | `backend/test/villages.e2e-spec.ts` | Tested |
| Search, sorting, filtering, pagination | `backend/test/villages.e2e-spec.ts` | Tested |
| Geography and relationships | `backend/test/village-relationships.e2e-spec.ts` | Tested |
| Historical population records | `backend/src/population/population.service.spec.ts` | Verified by existing unit tests |
| History, heritage, landmarks | `backend/test/village-history-heritage.e2e-spec.ts` | Tested |
| Agriculture, economy and facilities | `backend/src/agriculture/agriculture.service.spec.ts`, `backend/src/economy/economy.service.spec.ts`, `backend/src/facilities/facilities.service.spec.ts` | Verified by existing unit tests |
| External API and failure handling | `backend/test/geocoding.e2e-spec.ts`, `backend/src/integrations/geocoding/` | Tested |
| Sources, verification, audit and conflicts | `backend/test/sources.e2e-spec.ts`, `backend/test/verification.e2e-spec.ts`, `backend/test/domain-audit.e2e-spec.ts`, `backend/test/population-conflicts.e2e-spec.ts` | Tested |
| Authentication, RBAC and security | `backend/test/auth.e2e-spec.ts`, `docs/security.md` | Tested; historical JWT risk documented |
| Relational database, ORM, migrations | `backend/src/database/`, `docs/database/erd.md` | Tested; 15 fresh migrations |
| Raw SQL and indexing decisions | `backend/src/villages/`, `docs/performance-report.md`, ADR 007 | Evidence available |
| Versioned REST API and validation | `backend/test/`, `docs/api/openapi.json`, `docs/api-conventions.md` | Tested; independent audit confirmed regenerated OpenAPI matches committed specification |
| Docker deployment | `docker-compose.yml`, `docs/deployment.md` | Verified |
| Read-heavy and authenticated write-load tests | `load-tests/`, `docs/performance-report.md` | Evidence available |
| Architecture and engineering decisions | `docs/architecture.md`, `docs/adr/` | Seven ADR files present |
| Git workflow and contributions | `docs/git-workflow.md` | Commits, PR merges and recorded approvals documented; review exceptions disclosed |
| API-Dog or equivalent documentation | `docs/api/openapi.json`, docs/api/README.md (Apidog verification, November 25-26, 2026) | Documented and verified |
| Final approved release | PR #28, `v1.0.0`, `docs/release-verification.md` | Merged, tagged, published and archived |

This checklist records available verification evidence and does not guarantee full rubric compliance.
