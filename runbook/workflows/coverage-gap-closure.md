---
name: coverage-gap-closure
description: Close uncovered or failing requirement gaps.
trigger: Coverage matrix has a planned, blocked, or failing row, or a requirement has no test.
agents:
  - orchestrator
  - feature-architect
  - test-engineer
  - release-critic
skills:
  - coverage-matrix
  - definition-of-success
  - deterministic-tests
  - test-generation
inputs:
  - coverage matrix
  - failing or untested success assertion
  - relevant contract
outputs:
  - closed matrix rows
  - new or corrected tests
  - test evidence
verification: Full suite green twice and no orphan test or requirement
---

# Workflow: Coverage Gap Closure

## Stages
1. **Isolate** — `test-engineer` quotes the failing/uncovered assertion and maps it to one matrix row and one contract. Gate G1.
2. **Diagnose** — `feature-architect` decides whether the gap is a missing test, a wrong assertion, or missing behavior; update the contract, never weaken the assertion silently. Gate G2.
3. **Write** — `test-engineer` applies `test-generation` and `deterministic-tests` to add the missing test, keeping ids stable. Gate G3.
4. **Close** — implementer fixes behavior only if the assertion was correct; re-run the matrix and mark rows `passing` with fresh output. Gate G4.
5. **Verify** — `release-critic` re-runs `bun run test` twice, `bun run validate`, and Rust tests when applicable. Gate G5.

## Gates
| Gate | Condition | Owner | On failure |
|---|---|---|---|
| G1 | One row and one contract identified | test-engineer | Reject vague gap |
| G2 | Assertion preserved or formally superseded | feature-architect | Reopen specification |
| G3 | Test is deterministic and id matches contract | test-engineer | Rewrite test |
| G4 | No missing or orphan rows | orchestrator | Continue closure |
| G5 | Independent verdict pass | release-critic | Return with quoted assertion |

## Rollback
Remove only the newly added test/behavior for the affected row and restore the matrix status to its prior value. Do not delete other tests to make the suite green; a superseded assertion must be replaced, not erased.

## Success criteria
- Matrix row count equals assertion count; all rows `passing`.
- Two consecutive `bun run test` runs identical; `bun run validate` exits 0.
- No network, clock, or random dependence introduced.
