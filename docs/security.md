# Security

## Passwords and sessions

[Registration validation](../backend/src/auth/dto/register.dto.ts) requires 10–128 characters with uppercase, lowercase, a digit and a special character. [AuthService](../backend/src/auth/auth.service.ts) normalizes email, hashes passwords with Argon2id using the library's default costs, stores the encoded hash and verifies it on login. Public user data excludes the hash. Registration discloses when an email is already registered.

[AuthModule](../backend/src/auth/auth.module.ts) signs access JWTs containing subject, email and roles. The [environment schema](../backend/src/config/environment.schema.ts) defaults access expiry to 15 minutes and refresh expiry to seven days. AuthService issues opaque refresh tokens from 64 random bytes, returns them to the client and stores SHA-256 digests. Refresh checks expiry, revocation and active-user status, then issues a replacement and revokes the original within one transaction. The lookup does not take a row lock, so concurrent reuse protection remains unverified. Logout revokes the submitted refresh token. Active access tokens retain their expiry and protected requests continue to check account status.

## Authorization and HTTP

[JWT validation](../backend/src/auth/jwt.strategy.ts) verifies Bearer tokens and loads current roles from PostgreSQL on protected requests. [RolesGuard](../backend/src/auth/roles.guard.ts) enforces route metadata. Registration grants VIEWER by default. Village reads require authentication, village writes require EDITOR or ADMIN, and conflict resolution requires ADMIN. Registration, login, refresh and logout use their route-specific authentication flow. See the [village controller](../backend/src/villages/villages.controller.ts), [auth controller](../backend/src/auth/auth.controller.ts) and [conflict controller](../backend/src/conflicts/population-conflicts.controller.ts).

[AppModule](../backend/src/app.module.ts) registers Nest throttling globally with process-local counters. The production default is 100 per 60 seconds, with a production maximum of 100 for the configurable limit. Login and registration each override the limit to 10 per 60 seconds. Rejected requests return HTTP 429. The [performance Compose override](../docker-compose.performance.yml) permits a higher limit in the local benchmark configuration.

[Bootstrap](../backend/src/main.ts) configures one allowed frontend origin with credentials enabled. The default is localhost:5173 over HTTP and deployment can set FRONTEND_ORIGIN. CORS governs browser requests and should be used alongside the route guards. Bootstrap does not establish HTTPS.

## Secrets and audit

Database credentials and JWT settings come from the environment. Production requires a JWT secret of at least 32 characters. [Compose](../docker-compose.yml) requires a database password and JWT secret. The [.gitignore](../.gitignore) excludes local environment files and keeps example files available for setup. Development defaults are for local use.

[Identity audit](../backend/src/identity/users.service.ts) records account status and role changes. [Domain audit](../backend/docs/domain-audit-provenance.md) records selected fields for covered operations with the actor and transaction. [The HTTP exception filter](../backend/src/common/http-exception.filter.ts) shapes API errors. Application-wide log redaction, centralized logging, MFA, and formal penetration testing have not been established by this review.
