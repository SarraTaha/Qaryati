# Domain audit and provenance

Qaryati keeps domain audit events in `domain_audit_logs`, separate from identity
audit events. The authenticated actor is taken from `user.sub`; clients cannot
choose it. Payloads are explicit allowlists and exclude credentials and tokens.

## Implemented coverage

| Entity               | Implemented audited operations         |
| -------------------- | -------------------------------------- |
| Village              | CREATE, UPDATE                         |
| Population record    | CREATE; SUBMIT, VERIFY, REJECT, REVISE |
| Source               | CREATE, UPDATE, DELETE                 |
| Historical event     | CREATE; verification transitions       |
| Village history      | CREATE; verification transitions       |
| Heritage             | CREATE; verification transitions       |
| Landmark             | CREATE; verification transitions       |
| Agricultural product | CREATE                                 |
| Economic activity    | CREATE                                 |
| Community facility   | CREATE                                 |
| Population conflict  | DETECT, REOPEN, RESOLVE                |

No update/delete endpoint exists for population, history, events, heritage,
landmarks, agriculture, economy or facilities, so this document does not claim
audit coverage for those nonexistent operations. Alternative-name and village
relationship writes are not currently domain-audited.

## Atomicity

Each covered write and its audit row use the same TypeORM transaction and
`EntityManager`. An audit insertion failure aborts the transaction. Verification
and conflict resolution also use pessimistic row locks to prevent concurrent
decisions from committing inconsistent states.

## Population evidence and conflicts

`(village_id, reference_year, source_reference)` rejects an exact repeated
source claim. Different sources may submit the same value; that is compatible
evidence and does not create a conflict. Two distinct population values for the
same village/year create a `population_conflicts` group whose join rows preserve
all original `population_records`.

Only ADMIN can resolve a conflict. The selected record must be a group member and
must reference a structured `sources` row. Resolution verifies the selected
claim, rejects competing claims, records the decision and actor, and writes the
audit event in one transaction. A later distinct claim reopens the group rather
than deleting or overwriting earlier evidence.

## Database constraints

The migration `1761630000000-add-population-conflicts-and-audit-expansion.ts`
adds conflict tables, foreign keys, one group per village/year, unique claim
membership and valid unresolved/resolved state combinations. It also extends the
audit CHECK constraints for the entity types and actions listed above. Earlier
migrations remain unchanged.
