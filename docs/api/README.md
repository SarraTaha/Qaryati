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

The [authentication suite](../../backend/test/auth.e2e-spec.ts) covers login,
refresh rotation and logout. The [village suite](../../backend/test/villages.e2e-spec.ts)
covers authenticated reads and writes and representative error responses. These
checks use Supertest. API-Dog import, execution and screenshots remain pending.
No installed API-Dog entry was found during the local check. An instructor
decision is still needed if the generated spec and automated evidence will be
submitted in place of API-Dog.
