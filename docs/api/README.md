# OpenAPI export and API-Dog import

Generate the file from the real NestJS decorators and module graph:

```powershell
pnpm --dir backend openapi:export
```

The application environment and PostgreSQL must be available because the real
`AppModule` is initialized. The command writes `docs/api/openapi.json`.

In API-Dog, open a project, choose **Import Data**, select **OpenAPI/Swagger**,
upload `docs/api/openapi.json`, review the preview and confirm. Configure the
environment base URL separately (for example `http://localhost:3000/api/v1`)
and add a Bearer token for protected endpoints.

## Verification record

On 2026-11-25, the real Nest application initialized against an isolated
PostgreSQL 17 database after all 15 migrations. The exported document matched
the checked-in JSON byte for byte. The API contract requires a Bearer token for
village reads. Use the health endpoint for an anonymous request, then check
village reads first without a token (401) and again with a VIEWER token (200).
Use an EDITOR token for village creation and a VIEWER token to confirm that
creation returns 403. Run invalid-body and missing-resource cases against the
same disposable database.

Reproduce the comparison from a clean checkout against the isolated database:

```powershell
$before = (Get-FileHash docs/api/openapi.json -Algorithm SHA256).Hash
pnpm --dir backend openapi:export
if ($LASTEXITCODE -ne 0) { throw 'OpenAPI export failed' }
$after = (Get-FileHash docs/api/openapi.json -Algorithm SHA256).Hash
if ($before -ne $after) { throw 'The generated OpenAPI document differs' }
```

The class-level JWT guard and VIEWER/EDITOR/ADMIN route metadata in the
[village controller](../../backend/src/villages/villages.controller.ts)
make village reads authenticated by design. This is the implemented behavior
for the assignment's village retrieval scenario.

The [authentication suite](../../backend/test/auth.e2e-spec.ts) covers login,
refresh rotation and logout. The [village suite](../../backend/test/villages.e2e-spec.ts)
covers authenticated reads and writes and representative error responses. These
checks use Supertest. On 2026-11-25, Apidog reported a successful import
with 49 endpoint/Markdown entries, 38 schemas and one security scheme.
Apidog Desktop sent `GET /api/v1/health` to the isolated local backend and
received HTTP 200 with `status: ok` and `database: up`. Its validation panel
flagged a missing response body schema. The health Swagger annotation now
describes the JSON body. Re-import the updated spec and repeat validation.
On 2026-11-26, screenshots from Apidog Desktop confirmed:

| Request | Observed result |
| --- | --- |
| Health after importing the updated schema | 200, response validation passed |
| Register a test viewer | 201, response validation passed |
| Log in as the test viewer | 200, response validation passed |
| Rotate the refresh token | 200, response validation passed |
| List villages as the viewer | 200, response validation passed |
| List villages without credentials | 401, response validation flagged the documented type of `message` |
| List villages with empty query parameters as the viewer | 400, invalid input rejected |

The error response schema now describes `message` as either a string or an
array of strings, matching the observed 401 and 400 responses. Revalidation
in Apidog against the exported correction is pending.

Separate local PowerShell requests on the isolated backend confirmed 403 for
viewer creation, 400 for `page=0`, 404 for a missing village, and 201 for a
disposable editor creating a village. Reading that created village returned 200. These results
were produced outside Apidog. Apidog verification of forbidden writes, missing
resources and a successful editor write remains pending.
The web client reported a CORS error on localhost. The desktop client reached
the same URL successfully. Keep the test database isolated and redact tokens
and passwords from any screenshots.

## Student 4 handover

Use the generated OpenAPI contract and the isolated database instructions
above for API verification. Read the [testing strategy](../engineering-decisions.md)
for the serial E2E command and local results. Preserve the existing performance
evidence in the [performance report](../performance-report.md). Before release,
record the API-Dog evidence or instructor-approved substitute and verify the
GitHub checks and team review on PR #26.
