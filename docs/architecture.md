# Architecture

Qaryati is a NestJS modular monolith. Controllers form the authenticated REST
boundary; services own use cases and transactions; TypeORM persists to
PostgreSQL. Domain modules do not call the external geocoder directly.

```mermaid
flowchart LR
  Client[Web / API clients] -->|HTTPS JSON + JWT| API[NestJS API boundary]
  API --> Auth[Auth + RBAC]
  API --> Villages[Villages / geography]
  API --> Sources[Sources / provenance]
  API --> Population[Population]
  API --> Knowledge[History / events / heritage / landmarks]
  API --> Community[Agriculture / economy / facilities]
  API --> Verification[Verification workflow]
  API --> Conflicts[Population conflict review]
  API --> Geo[Geocoding adapter]
  Population --> Conflicts
  Conflicts --> Verification
  Villages --> Audit[Domain audit]
  Sources --> Audit
  Population --> Audit
  Knowledge --> Audit
  Community --> Audit
  Verification --> Audit
  Conflicts --> Audit
  Villages --> DB[(PostgreSQL 17)]
  Sources --> DB
  Population --> DB
  Knowledge --> DB
  Community --> DB
  Verification --> DB
  Conflicts --> DB
  Audit --> DB
  Geo -->|bounded outbound search| Nominatim[OpenStreetMap Nominatim]
```

## Transaction boundaries

- Audited writes persist the domain row and audit row with the same TypeORM
  `EntityManager`; an audit failure rolls back the business write.
- Verification locks the record, validates the transition, updates it and writes
  the transition audit before commit.
- Conflict resolution locks the conflict and every claim, verifies membership
  and structured provenance, updates all verification states, stores the decision
  and writes its audit. A concurrent second decision observes `RESOLVED`.

Identity audit remains separate because authentication and role administration
have different payload, retention and query concerns from village knowledge.
