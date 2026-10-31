# Database ERD

This diagram follows the TypeORM migrations through
`1761630000000-add-population-conflicts-and-audit-expansion.ts`.

```mermaid
erDiagram
  USERS ||--o{ USER_ROLES : has
  ROLES ||--o{ USER_ROLES : grants
  USERS ||--o{ REFRESH_TOKENS : owns
  USERS ||--o{ AUDIT_LOGS : identity_actor
  USERS ||--o{ DOMAIN_AUDIT_LOGS : domain_actor
  GOVERNORATES ||--o{ VILLAGES : contains
  VILLAGES ||--o{ VILLAGE_ALTERNATIVE_NAMES : names
  VILLAGES ||--o{ POPULATION_RECORDS : claims
  VILLAGES ||--o{ VILLAGE_HISTORIES : history
  VILLAGES ||--o{ VILLAGE_HISTORICAL_EVENTS : events
  VILLAGES ||--o{ VILLAGE_CULTURAL_HERITAGE : heritage
  VILLAGES ||--o{ VILLAGE_LANDMARKS : landmarks
  VILLAGES ||--o{ AGRICULTURAL_PRODUCTS : agriculture
  VILLAGES ||--o{ VILLAGE_ECONOMIC_ACTIVITIES : economy
  VILLAGES ||--o{ VILLAGE_FACILITIES : facilities
  VILLAGES ||--o{ VILLAGE_RELATIONSHIPS : source
  VILLAGES ||--o{ VILLAGE_RELATIONSHIPS : target
  SOURCES ||--o{ POPULATION_RECORDS : supports
  SOURCES ||--o{ VILLAGE_HISTORIES : supports
  SOURCES ||--o{ VILLAGE_HISTORICAL_EVENTS : supports
  SOURCES ||--o{ VILLAGE_CULTURAL_HERITAGE : supports
  SOURCES ||--o{ VILLAGE_LANDMARKS : supports
  VILLAGES ||--o{ POPULATION_CONFLICTS : fact
  POPULATION_CONFLICTS ||--|{ POPULATION_CONFLICT_CLAIMS : groups
  POPULATION_RECORDS ||--o| POPULATION_CONFLICT_CLAIMS : member
  POPULATION_RECORDS ||--o| POPULATION_CONFLICTS : accepted_claim
  USERS ||--o{ POPULATION_CONFLICTS : resolves

  POPULATION_RECORDS {
    bigint id PK
    bigint village_id FK
    int reference_year
    int population
    text source_reference
    bigint source_id FK
    text verification_status
    bigint reviewed_by_user_id FK
    timestamptz reviewed_at
    text rejection_reason
  }
  POPULATION_CONFLICTS {
    bigint id PK
    bigint village_id FK
    int reference_year
    text status
    bigint accepted_claim_id FK
    text resolution_note
    bigint resolved_by_user_id FK
    timestamptz resolved_at
  }
  POPULATION_CONFLICT_CLAIMS {
    bigint conflict_id PK_FK
    bigint population_record_id PK_FK
    timestamptz created_at
  }
  DOMAIN_AUDIT_LOGS {
    bigint id PK
    bigint actor_user_id FK
    text entity_type
    bigint entity_id
    text action
    jsonb changes
    timestamptz created_at
  }
```

The population uniqueness constraint is `(village_id, reference_year,
source_reference)`. Equal values from different sources are compatible claims;
distinct values create one conflict group while the membership table preserves
every original record. BIGINT values are strings in TypeScript responses.
