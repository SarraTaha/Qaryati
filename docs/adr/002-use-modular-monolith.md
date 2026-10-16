# ADR 002: Use a Modular Monolith

## Status

Accepted

## Context

Qaryati contains several related domains, but it is developed by a four-person course team under one deadline. Distributed services would add deployment, networking, consistency, tracing, and testing complexity without a demonstrated need.

## Decision

Deploy one NestJS backend organized into explicit domain modules with controlled dependencies.

## Alternatives considered

- A traditional layered application could make domain ownership and boundaries less visible.
- Microservices could isolate deployment units but would add disproportionate operational and consistency costs.

## Consequences

- Local development, transactions, testing, and deployment remain manageable.
- Module boundaries allow parallel work and future extraction if justified.
- The team must actively prevent unrestricted cross-module imports and a shared-code dumping ground.
