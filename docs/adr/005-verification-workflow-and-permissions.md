# ADR 005: Verification Workflow, Permissions & Data Governance

**Status:** Accepted  
**Date:** 2026-10-28

## Context

Qaryati manages village information contributed by users with different roles. Records require a controlled review process so that unverified information is not presented as officially verified.

The verification workflow applies to:

- Population records
- Village histories
- Historical events
- Cultural heritage
- Landmarks

## Decision

Each supported record has a verification status:

- `DRAFT` — Newly created or returned for revision.
- `PENDING_REVIEW` — Submitted for administrator review.
- `VERIFIED` — Approved by an administrator.
- `REJECTED` — Rejected with a reason.

### State transitions

```mermaid
stateDiagram-v2
    [*] --> DRAFT
    DRAFT --> PENDING_REVIEW: SUBMIT
    PENDING_REVIEW --> VERIFIED: VERIFY
    PENDING_REVIEW --> REJECTED: REJECT
    REJECTED --> DRAFT: REVISE
```

Invalid transitions return HTTP `409 Conflict`.

## Permission matrix

| Action | VIEWER | EDITOR | ADMIN |
|---|---|---|---|
| Read records | Yes | Yes | Yes |
| Submit a draft | No | Yes | Yes |
| Verify a pending record | No | No | Yes |
| Reject a pending record | No | No | Yes |
| Return a rejected record to draft | No | Yes | Yes |

Authentication is required for workflow transitions. Unauthorized requests return HTTP `401`; insufficient permissions return HTTP `403`.

## Source and provenance requirements

Verification requires a valid structured source reference (`sourceId`).

Legacy records with text-only source information are retained and default to `DRAFT`, but cannot become `VERIFIED` until a valid structured source is associated with them.

## Review metadata

Records include:

- `verification_status`
- `reviewed_by_user_id`
- `reviewed_at`
- `rejection_reason`

Verification and rejection record the reviewer and review timestamp. Rejection also records a required reason.

Submitting or revising a record clears the previous review metadata.

## API

Workflow endpoints follow this pattern:

`POST /api/v1/verification/:resource/:id/:action`

Supported resources:

- `population`
- `history`
- `events`
- `heritage`
- `landmarks`

Supported actions:

- `submit`
- `verify`
- `reject`
- `revise`

The rejection action requires a reason in the request body.

Population, events, heritage, and landmarks listing endpoints support filtering by verification status.

## Audit and transaction integrity

Every successful status transition creates a domain audit log containing the actor, entity type, action, and status change.

The record update and audit insertion execute within the same PostgreSQL transaction. If audit recording fails, the transaction rolls back, leaving the persisted record status unchanged.

Record-level pessimistic locking prevents concurrent review transitions from racing.

## Data governance

Existing records remain available, including unverified and legacy records. Verification status is exposed separately so clients can distinguish draft, pending, verified, and rejected information.

The workflow does not allow a direct transition from `VERIFIED` back to `DRAFT`. Any future correction or re-verification workflow requires a separate design decision.

## Testing

Coverage includes:

- Valid and invalid state transitions
- Role-based permissions
- Structured-source requirements
- Rejection reasons and review metadata
- Domain audit entries
- Verification-status filtering
- Malformed record identifiers
- Transaction rollback when audit recording fails

Both unit tests and database-backed end-to-end tests are used.

## Consequences

The system gains explicit review states, role-controlled approvals, traceable decisions, and atomic audit logging.

Unverified information remains accessible but is clearly distinguishable from verified information.