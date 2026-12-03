---
name: feature-to-launch
description: Feature request to documented, verified launch.
trigger: New Topos surface, Canvas node, tool, agent behavior, or user-visible feature request.
agents:
  - orchestrator
  - feature-architect
  - spine-guardian
  - ludvig-designer
  - test-engineer
  - docs-scribe
  - release-critic
skills:
  - repo-survey
  - contract-first-feature
  - definition-of-success
  - spine-validation
  - ludvig-token-audit
  - deterministic-tests
  - coverage-matrix
  - docs-sync
inputs:
  - request
  - README.md, docs/README.md, docs/PLAN.md, docs/DESIGN.md, docs/Q*.md
  - design/registry.ludvig.json and theme blobs
outputs:
  - feature-contract and change-contract
  - implemented code and deterministic tests
  - synchronized docs
  - release verdict
---

# Workflow: Feature to Launch

## Stages
1. **Discover** — `orchestrator` runs `repo-survey`; `feature-architect` maps the request to existing stable ids in the spine and root docs. Gate G1.
2. **Specify** — `feature-architect` writes the `feature-contract`, `definition-of-success`, and coverage matrix skeleton; `orchestrator` opens the `change-contract`. Gate G2.
3. **Structure and design** — `spine-guardian` adds/validates surfaces, nodes, tools, commands; `ludvig-designer` audits any token or layout change. Gate G3.
4. **Implement** — owning agents change only their path sets; `test-engineer` writes deterministic tests from the contract before or alongside code. Gate G4.
5. **Verify** - `orchestrator` checks gates, runs `bun run test` and `bun run validate`; `docs-scribe` syncs README, `docs/README`, `docs/PLAN`, `docs/Q*` and `docs/changelog.csv`. Gate G5.
6. **Launch** — `release-critic` re-runs all evidence independently and issues the verdict. Gate G6.

## Gates
| Gate | Condition | Owner | On failure |
|---|---|---|---|
| G1 | Request maps to real docs/spine ids; no source of truth missing | orchestrator | Return to request clarification |
| G2 | Required contract fields and success assertions present | orchestrator | Rewrite contract, no code |
| G3 | Spine validation and token audit pass | spine-guardian / ludvig-designer | Reject structural change |
| G4 | Tests deterministic; owner path scope respected | test-engineer | Revert out-of-scope edits |
| G5 | Docs match spine and code; full suite green | docs-scribe | Reopen doc-sync rows |
| G6 | Independent verdict pass with no drift | release-critic | Return to owning agent with quoted assertion |

## Rollback
Revert each change atomically using the `change-contract` file list: restore prior spine/token blobs, remove added ids from docs, and revert code plus tests together. Never delete a source of truth to make validation pass; mark the contract `superseded` with a replacement id instead.

## Success criteria
- Acceptance checklist from the contract fully checked with fresh evidence.
- `bun run test` (twice), `bun run validate`, `bun run build`, and Rust tests when applicable all pass.
- No orphan id, no doc drift, no hardcoded color, no unapproved Ethos grant.
- `release-critic` verdict is `pass`.
