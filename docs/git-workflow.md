# Git and GitHub Workflow

## Protected branches

- `main`: stable, submission-ready releases.
- `develop`: integration branch for completed work.

Direct pushes to these branches are not allowed. Changes are merged through Pull Requests after review and automated checks.

## Work sequence

1. Create or select a GitHub Issue with clear acceptance criteria.
2. Create a branch from the latest `develop`.
3. Implement one focused change.
4. Commit small, coherent units of work.
5. Push the branch and open a Pull Request to `develop`.
6. Link the Issue and describe changes, tests, migrations, and design decisions.
7. Obtain at least one team review and pass automated checks.
8. Squash or merge according to the repository setting, then delete the branch.

## Branch naming

```text
feature/<issue>-<short-description>
fix/<issue>-<short-description>
test/<issue>-<short-description>
docs/<issue>-<short-description>
chore/<issue>-<short-description>
perf/<issue>-<short-description>
```

## Commit naming

Use an imperative Conventional Commit subject:

```text
feat: add village creation endpoint
fix: prevent duplicate population records
test: cover editor authorization rules
docs: add database relationship decisions
chore: configure PostgreSQL container
perf: optimize village name search
refactor: extract geocoding provider interface
```

Avoid `update`, `changes`, `final`, `my work`, and other subjects that do not describe the change.

## Pull Request template

```markdown
## Summary

## Changes

## Testing

## API or database impact

## Design decisions

## Screenshots

## Related issue
Closes #...

## Checklist
- [ ] Tests pass
- [ ] Validation and authorization are covered
- [ ] Swagger/API documentation is updated
- [ ] Migrations and environment changes are documented
- [ ] No secrets or sensitive data are committed
```

## Definition of done

A task is done only when implementation, validation, authorization, error handling, tests, documentation, and review are complete. Frontend changes also include responsive states and screenshots; API changes include OpenAPI updates; schema changes include a migration.

## Four-member ownership model

Ownership coordinates work but does not create silos. Each member reviews another member's Pull Requests.

| Workstream | Primary owner | Review partner |
|---|---|---|
| Platform, authentication, security, Docker, CI | Sarra Taha (`@SarraTaha`) | Afnan (`@afnan123439`) |
| Village identity, geography, search, geocoding | Marah (`@Marah30`) | Sarra |
| Population, sources, verification, audit | Shireen Fathi (`@s12323530-source`) | Marah |
| History, heritage, landmarks, economy, facilities, frontend integration | Afnan Issam Farouq Ratroot (`@afnan123439`) | Shireen |

Testing, documentation, performance work, and final integration are shared responsibilities.
