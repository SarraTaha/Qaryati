# ADR 006: Domain audit design

- Status: Accepted
- Date: 2026-10-30

## Decision

Keep `domain_audit_logs` separate from identity `audit_logs`. Domain services
select meaningful, non-sensitive fields and write the domain change and audit
event with the same `EntityManager` transaction.

The logical `entity_type/entity_id` reference is polymorphic and therefore not a
database foreign key. Actor IDs remain foreign keys to users.

## Consistency rules

1. An audited business write never commits without its audit event.
2. Verification locks its row and follows ADR 005.
3. A population conflict is one fact `(village, year)` with preserved member
   claims. Resolution locks the group and claims, accepts exactly one sourced
   claim, rejects competitors and records actor, time, note and prior states.
4. A later distinct claim reopens the conflict instead of overwriting evidence.

## Consequences

Explicit payload construction is repetitive but prevents accidental storage of
tokens, passwords or arbitrary DTO fields. Same-transaction audit increases
write work and availability coupling but provides atomicity. Polymorphic audit
references require application interpretation and allow history to remain after
a supported domain deletion.
