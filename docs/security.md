# Security

## Password security

[Registration validation](../backend/src/auth/dto/register.dto.ts) requires 10–128 characters with uppercase, lowercase, a digit and a special character. [AuthService](../backend/src/auth/auth.service.ts) normalizes email, stores encoded Argon2id hashes and verifies them on login. Public user data excludes the hash. The installed argon2 0.44.0 defaults are 65,536 KiB memory, 3 iterations and parallelism 4, as defined in its `argon2.cjs`.

## Authentication

[AuthModule](../backend/src/auth/auth.module.ts) signs access JWTs containing subject, email and roles. The [environment schema](../backend/src/config/environment.schema.ts) defaults access expiry to 15 minutes and refresh expiry to seven days. AuthService issues opaque refresh tokens from 64 random bytes, returns them to the client and stores SHA-256 digests. Refresh checks expiry, revocation and active-user status, then issues a replacement and revokes the original within one transaction. The lookup does not take a row lock, so concurrent reuse protection remains unverified. Logout revokes the submitted refresh token. Active access tokens retain their expiry and protected requests continue to check account status.

## Authorization

[JWT validation](../backend/src/auth/jwt.strategy.ts) verifies Bearer tokens and loads current roles from PostgreSQL on protected requests. [RolesGuard](../backend/src/auth/roles.guard.ts) enforces route metadata. Registration grants VIEWER by default. VIEWER can read villages, EDITOR can write village records, and ADMIN can also resolve conflicts and manage role assignments through the [users controller](../backend/src/identity/users.controller.ts). See the [village controller](../backend/src/villages/villages.controller.ts), [auth controller](../backend/src/auth/auth.controller.ts) and [conflict controller](../backend/src/conflicts/population-conflicts.controller.ts).

## API protection

[AppModule](../backend/src/app.module.ts) registers Nest throttling globally with process-local counters. The default is 100 requests per route and IP per 60 seconds. Production config rejects a limit above 100. Login and registration each use 10 per 60 seconds. The default throttler emits HTTP 429 and a `Retry-After` header in seconds when it blocks a request. It uses Express `req.ip` and bootstrap does not configure proxy trust. The isolated [performance Compose override](../docker-compose.performance.yml) uses test mode and 10,000 requests per 60 seconds for routes without overrides.

## Cross-origin security

[Bootstrap](../backend/src/main.ts) allows one FRONTEND_ORIGIN, defaulting to `http://localhost:5173`, with credentials enabled. Express CORS defaults allow GET, HEAD, PUT, PATCH, POST and DELETE and reflect requested preflight headers. A browser at a different origin cannot read the response through CORS. Route authentication still applies independently.

## Secrets management

Database credentials and JWT settings come from the environment. Production requires a JWT secret of at least 32 characters and does not reject known placeholders by value. [Compose](../docker-compose.yml) requires a database password and JWT secret. The [root example](../.env.example) contains placeholders and the [backend example](../backend/.env.example) uses development defaults. The [.gitignore](../.gitignore) excludes local environment files while retaining the examples.

## Logging and audit

[Identity audit](../backend/src/identity/users.service.ts) records account status and role changes. [Domain audit](../backend/docs/domain-audit-provenance.md) records selected fields for covered operations. The inspected bootstrap, correlation middleware and [exception filter](../backend/src/common/http-exception.filter.ts) do not log request bodies. The filter emits a generic message for unexpected exceptions and does not serialize stacks. It forwards HTTP exception messages and the original URL, including query strings. The registration password validator emits length and format messages without echoing the submitted password.

## Known Security Limitations

- Bootstrap does not configure Helmet, TLS or a production-only Swagger restriction. Swagger is registered unconditionally at `/api/docs` with the default prefix.
- Registration returns a duplicate-account error that reveals whether an email is registered. Refresh rotation does not lock the token row. Concurrent reuse protection is unverified.
- The inspected request pipeline has no centralized log redaction. Throttling counters are local to each process and deployment behind proxies needs an explicit IP policy.
- This source review provides no formal audit or penetration-test evidence.

## Recommendations

Before production rollout, agree on proxy and HTTPS settings, configure security headers and Swagger access, reject example secrets, and review logging redaction and concurrent refresh behavior with the team.
