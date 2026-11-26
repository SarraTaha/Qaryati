# Database ERD

This diagram follows the TypeORM migrations through
[`1761640000000-add-village-trigram-indexes.ts`](../../backend/src/database/migrations/1761640000000-add-village-trigram-indexes.ts).

```mermaid
erDiagram
  USERS ||--o{ USER_ROLES : has
  ROLES ||--o{ USER_ROLES : grants
  USERS ||--o{ REFRESH_TOKENS : owns
  USERS ||--o{ AUDIT_LOGS : identity_actor
  USERS ||--o{ AUDIT_LOGS : identity_target
  USERS ||--o{ DOMAIN_AUDIT_LOGS : domain_actor
  GOVERNORATES ||--o{ VILLAGES : contains
  VILLAGES ||--o{ VILLAGE_ALTERNATIVE_NAMES : names
  VILLAGES ||--o{ POPULATION_RECORDS : claims
  VILLAGES ||--o| VILLAGE_HISTORIES : history
  VILLAGES ||--o{ VILLAGE_HISTORICAL_EVENTS : events
  VILLAGES ||--o{ VILLAGE_CULTURAL_HERITAGE : heritage
  VILLAGES ||--o{ VILLAGE_LANDMARKS : landmarks
  VILLAGES ||--o{ AGRICULTURAL_PRODUCTS : agriculture
  VILLAGES ||--o{ VILLAGE_ECONOMIC_ACTIVITIES : economy
  VILLAGES ||--o{ VILLAGE_FACILITIES : facilities
  VILLAGES ||--o{ VILLAGE_GEOGRAPHIC_RELATIONSHIPS : source
  VILLAGES |o--o{ VILLAGE_GEOGRAPHIC_RELATIONSHIPS : target
  SOURCES |o--o{ POPULATION_RECORDS : supports
  SOURCES |o--o{ VILLAGE_HISTORIES : supports
  SOURCES |o--o{ VILLAGE_HISTORICAL_EVENTS : supports
  SOURCES |o--o{ VILLAGE_CULTURAL_HERITAGE : supports
  SOURCES |o--o{ VILLAGE_LANDMARKS : supports
  USERS |o--o{ POPULATION_RECORDS : reviews
  USERS |o--o{ VILLAGE_HISTORIES : reviews
  USERS |o--o{ VILLAGE_HISTORICAL_EVENTS : reviews
  USERS |o--o{ VILLAGE_CULTURAL_HERITAGE : reviews
  USERS |o--o{ VILLAGE_LANDMARKS : reviews
  VILLAGES ||--o{ POPULATION_CONFLICTS : fact
  POPULATION_CONFLICTS ||--o{ POPULATION_CONFLICT_CLAIMS : groups
  POPULATION_RECORDS ||--o| POPULATION_CONFLICT_CLAIMS : member
  POPULATION_RECORDS |o--o{ POPULATION_CONFLICTS : accepted_claim
  USERS |o--o{ POPULATION_CONFLICTS : resolves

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
  AUDIT_LOGS {
    bigint id PK
    bigint actor_user_id FK
    bigint target_user_id FK
    text action
    jsonb details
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

The alternative-name table has its own primary key and a required village
foreign key. Its unique index combines village, normalized name, type and
language. Identity audit references actor and target users. Domain audit has
an actor FK and an index on the logical entity type and ID. The five verified
record types have nullable reviewer and source foreign keys. The verification
status requires a reviewer for verified and rejected records. The conflict
status requires an accepted claim and resolver for resolved conflicts. The
membership foreign key requires a conflict for each claim, while the database
allows a conflict row to exist before its claim rows are inserted.

The [trigram migration](../../backend/src/database/migrations/1761640000000-add-village-trigram-indexes.ts)
enables PostgreSQL's `pg_trgm` extension and adds three GIN indexes using
`gin_trgm_ops`:

- `idx_villages_name_ar_trgm` on `villages.name_ar`.
- `idx_villages_name_en_trgm` on `villages.name_en`.
- `idx_alternative_names_name_trgm` on `village_alternative_names.name`.

The target PostgreSQL installation must provide `pg_trgm`, and the migration
role must be able to create it if it is not already installed in the database.

| Table | Keys and constraints |
| --- | --- |
| `village_histories` | PK `id`, required FK `village_id`, and `uq_village_histories_village` enforce zero or one overview per village |
| `village_alternative_names` | PK `id`, required FK `village_id`, and unique normalized village/name/type/language identity |
| `village_geographic_relationships` | PK `id`, required source village FK and optional related village FK. CHECK constraints require one target and prevent self-reference. Separate partial unique indexes cover internal and external targets |
| `audit_logs` | PK `id`, required actor and target user FKs, indexed by actor or target and creation time |
| `domain_audit_logs` | PK `id`, required actor user FK, indexed by actor and by entity type/ID |
| `population_conflicts` | PK `id`, unique village/year, FKs to village, accepted claim and resolver |
| `population_conflict_claims` | Composite PK and FKs for conflict/record, with unique population-record membership |
