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
