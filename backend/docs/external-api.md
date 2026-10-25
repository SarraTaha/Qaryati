
# External Geocoding API Integration

## Overview

Qaryati integrates with OpenStreetMap Nominatim to provide
read-only place searches and normalized geographic coordinates.

The integration uses a provider abstraction so the external
service can be replaced without changing the API controller
or the geocoding service.

Provider: Nominatim (OpenStreetMap)

Official usage policy:
https://operations.osmfoundation.org/policies/nominatim/

## Endpoint

GET /api/v1/geocoding/search?query=Hebron

### Authentication and authorization

A valid JWT access token is required.

Allowed roles:
- ADMIN
- EDITOR
- VIEWER

Requests without a valid token return HTTP 401.
Requests without the required role return HTTP 403.

### Query validation

The `query` parameter:
- Is required.
- Must be a string.
- Must contain between 2 and 150 characters after trimming.
- Has surrounding whitespace removed.

Invalid requests return HTTP 400.

Search must be explicitly initiated by the user.
Autocomplete and search-on-every-keystroke are not supported.

### Example request

GET /api/v1/geocoding/search?query=Hebron
Authorization: Bearer <access_token>

### Example successful response

The following is an illustrative response, not a guaranteed
live result from Nominatim:

[
  {
    "displayName": "Hebron, Palestine",
    "latitude": 31.5326,
    "longitude": 35.0998,
    "provider": "nominatim",
    "externalId": "123456"
  }
]

An empty array indicates that no matching places were found.

The endpoint returns a maximum of five provider results.

## Provider abstraction

The integration is organized under:

src/integrations/geocoding/

Main components:

- geocoding-provider.interface.ts
  Defines the provider contract and normalized result type.

- nominatim.adapter.ts
  Calls the external Nominatim API, validates provider
  responses, and converts them to normalized results.

- geocoding.service.ts
  Coordinates caching and outbound rate limiting.

- geocoding-search.dto.ts
  Validates incoming search parameters.

- geocoding.controller.ts
  Defines the authenticated REST endpoint and Swagger docs.

- geocoding.module.ts
  Registers the controller, service, and provider adapter.

## Environment configuration

The backend supports these variables:

| Variable | Default | Description |
| --- | --- | --- |
| GEOCODING_BASE_URL | https://nominatim.openstreetmap.org | HTTPS provider base URL |
| GEOCODING_TIMEOUT_MS | 5000 | Request timeout in milliseconds |
| GEOCODING_CACHE_TTL_SECONDS | 86400 | Cache lifetime in seconds |
| GEOCODING_CACHE_MAX_ITEMS | 500 | Maximum cached queries |
| GEOCODING_USER_AGENT | Qaryati-University-Project | Application identifier (placeholder) |

Example configuration:

```env
GEOCODING_BASE_URL=https://nominatim.openstreetmap.org
GEOCODING_TIMEOUT_MS=5000
GEOCODING_CACHE_TTL_SECONDS=86400
GEOCODING_CACHE_MAX_ITEMS=500
GEOCODING_USER_AGENT=Qaryati-University-Project/1.0 (contact: your-real-contact@example.com)
```

IMPORTANT:
The example contact address is a placeholder. Replace it
with a real project contact before making live requests.

The default `Qaryati-University-Project` is also a
placeholder and should not be used unchanged for live traffic.

Do not put secrets, passwords, or personal search data
inside the User-Agent.

## Nominatim public API usage policy

Policy:
https://operations.osmfoundation.org/policies/nominatim/

The public service has strict usage restrictions.

### Outbound rate limiting

Nominatim permits an absolute maximum of one request
per second for the whole application, not per user.

Qaryati reserves outbound request slots at least 1100 ms
apart within a single backend process.

Cached results do not produce another provider request.

If an uncached request arrives before another slot is
available, the service returns HTTP 503 rather than
sending another request to Nominatim.

Identical concurrent requests share one in-flight lookup.

IMPORTANT:
The current in-memory limiter coordinates only one Node.js
backend process. Do not deploy multiple backend instances
against the public endpoint without a shared, global limiter.

### Caching

Results are cached in backend process memory.

- Default TTL: 86400 seconds (24 hours).
- Default maximum: 500 cached queries.
- Cached queries are case-insensitive.
- Repeated whitespace is normalized.
- Empty result arrays are cached.
- Expired entries are discarded.
- Old entries are evicted when the limit is exceeded.
- Cache is cleared when the backend process restarts.

This is not a distributed cache.

### Prohibited or restricted behavior

The public Nominatim service must not be used for:

- Autocomplete or search-as-you-type.
- Systematic harvesting of locations.
- Large-scale or recurring bulk geocoding.
- High-volume or distributed parallel requests.

Use manual searches only.

For higher traffic or multiple backend replicas,
use a suitable hosted provider or a self-hosted
geocoding service with its own usage limits.

### Attribution and data license

The user interface displaying the results must provide
appropriate attribution:

© OpenStreetMap contributors

Copyright and license information:
https://www.openstreetmap.org/copyright

OpenStreetMap data is provided under the ODbL license.

Do not submit confidential or personal information
to the public geocoding provider.

## External request behavior

The Nominatim adapter sends a GET request to `/search`
with these parameters:

- q: requested place name
- format: jsonv2
- limit: 5
- addressdetails: 0

Request headers include:

- User-Agent: configured application identifier
- Accept: application/json
- Accept-Language: ar,en

A finite timeout is configured for outbound requests.

Automatic retries are deliberately disabled to prevent
unexpected extra traffic against the public provider.

## Error handling

| Condition | HTTP status |
| --- | --- |
| Invalid search query | 400 Bad Request |
| Missing or invalid JWT | 401 Unauthorized |
| Insufficient role permissions | 403 Forbidden |
| Invalid or malformed provider response | 502 Bad Gateway |
| Unexpected provider HTTP error | 502 Bad Gateway |
| Provider timeout | 504 Gateway Timeout |
| Network or provider unavailable | 503 Service Unavailable |
| Provider returns HTTP 429 | 503 Service Unavailable |
| Provider returns HTTP 5xx | 503 Service Unavailable |
| Local outbound rate limit reached | 503 Service Unavailable |

Errors use the application's shared HTTP exception format,
including the correlation ID when available.

## Data safety

Geocoding is a read-only integration.

It does not:
- Create villages.
- Update stored village coordinates.
- Delete village records.
- Write geocoding results to PostgreSQL.
- Require any new database migration.

## Testing

Unit tests use a mocked provider or mocked fetch calls.
They do not send real requests to Nominatim.

Files:

- src/integrations/geocoding/geocoding.service.spec.ts
- src/integrations/geocoding/nominatim.adapter.spec.ts
- test/geocoding.e2e-spec.ts

Covered scenarios include:

- Successful normalized responses.
- Empty results.
- Input validation.
- JWT authentication.
- Cache reuse.
- Concurrent identical queries.
- Outbound rate limiting.
- HTTP 429 and 500 responses.
- Network failures and timeouts.
- Malformed provider responses.
- No automatic retries.

Run unit tests from the backend directory:

```powershell
pnpm.cmd test
```

Run end-to-end tests against the dedicated test database:

```powershell
$env:DATABASE_NAME="qaryati_audit_test"
pnpm.cmd test:e2e --runInBand
Remove-Item Env:DATABASE_NAME
```

The dedicated PostgreSQL test database must already exist
and have all required migrations applied.

Run code quality checks:

```powershell
pnpm.cmd lint
pnpm.cmd build
```

## Current deployment limitations

1. The limiter and cache are local to one backend process.
2. Live provider requests require a real identifying User-Agent.
3. No autocomplete or bulk geocoding is supported.
4. Provider availability and search results may vary.
5. Switching providers may require adapting the normalized
   response mapping and provider registration.
