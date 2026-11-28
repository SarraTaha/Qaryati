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

## Actual Contributions During Final Optimization and Release

The original four-member ownership model above remains unchanged.
The following table records actual cross-functional contributions
supported by Git history, rather than assigning exclusive ownership.

| Contributor | Verified contributions | Commit evidence |
|---|---|---|
| Sarra Taha (`@SarraTaha`) | Village search optimization, trigram indexes, performance tests, Docker readiness | `028952c`, `a7dc0a0`, `1098a7c` |
| Marah (`@Marah30`) | Sources provenance, write-load verification, SQL execution-plan and deployment checks | `1c2b90e`, `314baea`, `7a26316` |
| Shireen Fathi (`@s12323530-source`) | Verification workflow, geocoding, release CI correction, JWT redaction and release documentation | `bd10481`, `717ea4d`, `68e8e89`, `2a2e001` |
| Afnan Issam Farouq Ratroot (`@afnan123439`) | Population conflict resolution, audit coverage, API-Dog verification, architecture and documentation review | `b2e5c45`, `30275f9`, `9f96913` |

Relevant merged PRs visible in Git history include #22, #23, #24, #25, and #26.
Final verification work was merged in PR #27; PR #29 reconciled branch history and PR #28 integrated the final release into main.
Merge commits establish integration history, not independent proof of approval.
Recorded approvals and review exceptions are listed below.

### Pull Request Integration Evidence

The following merged Pull Requests are confirmed by Git merge commits:

| PR | Merge commit | Recorded merger |
|---|---|---|
| #26 | `d0609f1` | Afnan |
| #25 | `17f0abd` | Afnan |
| #24 | `f5de655` | Sarra |
| #23 | `645be1f` | Sarra |
| #22 | `3de8b67` | Afnan |
| #21 | `cb6f40f` | Afnan |
| #20 | `a4d8d8e` | Shireen |
| #19 | `de7d892` | Marah |

Source: `git log origin/develop --merges`.
These commits prove integration, not formal GitHub review approval.
### Final Release Review Evidence

| PR | Recorded approval | Review status |
|---|---|---|
| [#24](https://github.com/SarraTaha/Qaryati/pull/24) | `Marah30` | Approved; merged |
| [#25](https://github.com/SarraTaha/Qaryati/pull/25) | None visible | Merged by `afnan123439`; no formal approval recorded in the reviewed PR view |
| [#26](https://github.com/SarraTaha/Qaryati/pull/26) | `SarraTaha` | Earlier approval visible; later commits and pending reviewer indicators mean final-revision approval is not confirmed |
| [#27](https://github.com/SarraTaha/Qaryati/pull/27) | `SarraTaha` | Approved; merged |
| [#29](https://github.com/SarraTaha/Qaryati/pull/29) | `s12323530-source` | Approved; merged |
| [#28](https://github.com/SarraTaha/Qaryati/pull/28) | `s12323530-source` | Approved; merged into main |

The table records observed GitHub review evidence, not unanimous approval or proof that every historical PR followed the review policy. The final release was published as [v1.0.0](https://github.com/SarraTaha/Qaryati/releases/tag/v1.0.0) on 2026-11-27.
