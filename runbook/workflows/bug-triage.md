---
name: bug-triage
description: Reproduce, contract, fix, and verify a bug.
trigger: Bug report, failing test, crash, or incorrect behavior observed in Topos.
agents:
  - orchestrator
  - test-engineer
  - feature-architect
  - spine-guardian
  - ludvig-designer
  - tauri-bridge
  - docs-scribe
  - release-critic
skills:
  - repo-survey
  - deterministic-tests
  - coverage-matrix
  - definition-of-success
  - docs-sync
inputs:
  - bug report with reproduction steps
  - current tests and contracts
outputs:
  - failing deterministic regression test
  - corrected contract and fix
  - release verdict
verification: Regression test fails before fix and passes after
---

# Workflow: Bug Triage

## Stages
1. **Reproduce** — `orchestrator` records exact steps, affected surface (`module.browser`, `workspace.canvas`, `service.agent_host`, etc.) and expected vs actual. Gate G1.
2. **Contract** — `test-engineer` writes a deterministic failing regression test first; `feature-architect` states the intended behavior in a `change-contract` citing the doc/spine source. Gate G2.
3. **Locate** — route by symptom: spine ids → `spine-guardian`; tokens/layout → `ludvig-designer`; Rust/IPC → `tauri-bridge`; everything else → the path owner from `repo-survey`. Gate G3.
4. **Fix** — owning agent makes the smallest scoped change; no unrelated refactor, no source-of-truth rewrite to hide the bug. Gate G4.
5. **Close** — `test-engineer` marks the matrix row `passing`, `docs-scribe` updates known-issue/changelog text if present, run `bun run test` and `bun run validate`. Gate G5.
6. **Verify** — `release-critic` re-runs the regression test and full suite independently. Gate G6.

## Gates
| Gate | Condition | Owner | On failure |
|---|---|---|---|
| G1 | Reproduction and affected surface recorded | orchestrator | Request steps |
| G2 | Regression test fails deterministically | test-engineer | Improve fixture |
| G3 | Single correct owner assigned | orchestrator | Re-triage |
| G4 | Fix within contract file scope | owning agent | Revert |
| G5 | Full suite green and docs accurate | test-engineer / docs-scribe | Reopen |
| G6 | Independent verdict pass | release-critic | Return with failing output |

## Rollback
Restore the pre-fix files from the contract while keeping the new regression test marked `blocked` with the bug id. Never delete a failing test to close a bug; if the intended behavior changes, supersede the contract explicitly.

## Success criteria
- Regression test demonstrably failed before the fix and passes after.
- No flaky replacement (two clean `bun run test` runs), `bun run validate` passes, Rust tests run if IPC changed.
- Contract status is `verified` and docs no longer describe the bug as open.
