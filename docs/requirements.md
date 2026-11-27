# Project Requirements

## 1. Purpose

Qaryati is an API-centric platform for maintaining reliable, structured, and traceable knowledge about Palestinian villages. The primary goal is to demonstrate a complete professional software engineering lifecycle: requirements, architecture, implementation, testing, deployment, performance analysis, documentation, and justified trade-offs.

## 2. Functional scope

### 2.1 Village identity and administration

- Store a structured village record.
- Store the current Arabic name and an English representation when available.
- Support alternative spellings, transliterations, former names, and historical names.
- Store the documented meaning or origin of a village name.
- Associate a village with a governorate and relevant municipal relationship.
- Support search, filtering, sorting, and pagination.

### 2.2 Geography

- Store latitude, longitude, and a structured location description.
- Represent nearby villages or cities and their relationships.
- Store elevation and land area when reliable data is available.
- Display village locations on an interactive map.

### 2.3 Population history

- Model population as historical records, not a permanent number.
- Store population value, reference year or date, and source information.
- Retrieve the full population history for a village.
- Validate non-negative values, sensible years, duplicates, and conflicting sources.

### 2.4 History, heritage, and landmarks

- Store a historical overview for each village.
- Store selected historical events as timeline entries.
- Represent archaeological sites, traditional buildings, springs, religious sites, viewpoints, and other landmarks.
- Represent traditional crafts, foods, agricultural practices, and other cultural characteristics.
- Associate important historical content with source metadata.

### 2.5 Agriculture, economy, and community

- Represent major agricultural products, crops, crafts, industries, and other economic characteristics.
- Represent schools, clinics, libraries, community centers, parks, and sports facilities.
- Keep this scope informational; Qaryati is not a municipal complaint or service-management system.

### 2.6 Data provenance and verification

- Associate important historical and demographic information with sources.
- Support `DRAFT`, `PENDING_REVIEW`, `VERIFIED`, and `REJECTED` states.
- Permit only authorized roles to create, edit, verify, reject, or remove information.
- Record important modifications with actor, timestamp, operation, and changed values.
- Preserve conflicting sourced information for review instead of silently overwriting it.

### 2.7 Authentication and authorization

- Authenticate users using short-lived access tokens and rotating refresh tokens.
- Support `ADMIN`, `EDITOR`, and `VIEWER` roles.
- Enforce authorization in the backend, independent of frontend visibility.
- Allow administrators to manage users and roles.

### 2.8 External API integration

- Integrate a geocoding provider through an internal abstraction.
- Apply a finite timeout and handle provider failures without crashing the application.
- Retry only suitable transient failures.
- Respect provider rate limits and cache repeated queries when useful.
- Prevent provider-specific response formats from leaking into domain modules.

### 2.9 Frontend demonstration interface

The course specification evaluates the backend and does not require a user interface. Qaryati will nevertheless include a focused frontend to demonstrate the completed system.

- Login and role-aware navigation.
- Village list with search, filtering, sorting, and pagination.
- Village details with map, population chart, history timeline, and related records.
- Editor forms for structured village content.
- Administrator review, user management, and audit-log screens.
- Clear loading, empty, success, validation, and error states.

## 3. API requirements

- Expose versioned REST resources below `/api/v1`.
- Use resource-oriented URIs, appropriate methods, and appropriate HTTP status codes.
- Use request and response DTOs rather than exposing persistence entities.
- Validate every external input.
- Return a consistent structured error response containing a correlation ID.
- Document authentication, endpoints, schemas, examples, and errors with OpenAPI and API Dog.

## 4. Data requirements

- Use PostgreSQL as the mandatory relational database.
- Use TypeORM for normal persistence operations.
- Use parameterized raw SQL for selected justified reporting or performance-sensitive cases.
- Manage schema changes through committed migrations.
- Define foreign keys, uniqueness rules, nullability, indexes, and delete behavior explicitly.
- Use transactions for multi-step consistency boundaries.

## 5. Security requirements

- Hash passwords with Argon2.
- Never store or log plaintext passwords or tokens.
- Store only a hash of each refresh token.
- Validate configuration at startup and keep secrets outside source control.
- Configure CORS, security headers, and rate limiting.
- Avoid sensitive information in errors and logs.
- Protect privileged operations using role guards and ownership rules where applicable.

## 6. Quality and testing requirements

- Unit-test domain and application rules.
- Integration-test repositories, migrations, constraints, transactions, and raw SQL.
- End-to-end test major authentication, authorization, and village workflows.
- Test external integration success, timeout, rate limit, malformed response, and failure behavior.
- Keep tests automated and run them in continuous integration.

## 7. Performance requirements

- Implement a read-heavy k6 scenario for village search, listing, or details.
- Implement an authenticated write scenario for create or update operations.
- Report average response time, p95 latency, throughput, and error rate.
- Identify a measured bottleneck and its likely root cause.
- Apply one evidence-based improvement and report before-and-after results.

## 8. Operational requirements

- Run the API, frontend, and PostgreSQL consistently with Docker Compose.
- Provide development, test, and production-like configuration profiles.
- Provide health checks.
- Use structured logging, correlation IDs, appropriate levels, and sensitive-data redaction.
- Provide reproducible seed data for demonstration and testing.

## 9. Documentation requirements

- System overview and scope.
- Architecture diagram, boundaries, responsibilities, and dependency direction.
- ERD and important data-model decisions.
- API conventions, authentication flow, and error model.
- Security design.
- External integration design.
- Testing strategy.
- Performance results and optimization analysis.
- Deployment and configuration instructions.
- At least three Architecture Decision Records.

## 10. Out of scope

- Municipal complaint and service-management workflows.
- A general social network or public commenting system.
- Microservices and distributed transactions.
- A native mobile application.
- Unverified bulk data collection without provenance.

## 11. Acceptance criteria

The project is ready for submission only when a clean checkout can be started from documented instructions, migrations run successfully, automated tests pass, the main user journeys work, APIs are documented, required load tests and before/after analysis are available, and each team member has traceable GitHub activity.
