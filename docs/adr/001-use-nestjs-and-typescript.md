# ADR 001: Use NestJS and TypeScript

## Status

Accepted

## Context

The backend requires versioned REST APIs, authentication, authorization, validation, modularity, external integration, testing, documentation, and production-like configuration. Four developers must be able to work concurrently without losing structural consistency.

## Decision

Use Node.js with TypeScript and NestJS for the backend.

## Alternatives considered

- Express provides flexibility but requires the team to define and enforce more structure manually.
- Spring Boot provides mature enterprise capabilities but would introduce a different language and ecosystem.
- FastAPI provides productive typed APIs but does not align as closely with the selected TypeScript full-stack workflow.

## Consequences

- Modules, dependency injection, guards, pipes, interceptors, and testing utilities provide consistent patterns.
- TypeScript types can be shared conceptually across backend and frontend.
- The team must avoid placing business logic in controllers or becoming dependent on framework-specific classes in domain rules.
