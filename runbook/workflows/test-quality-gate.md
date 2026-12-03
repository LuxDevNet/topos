---
name: test-quality-gate
description: Independent gate proving the deterministic suite asserts desired outcomes before ship.
trigger: Any behavior change, test add/rename/prune, or before invoking release verification.
agents:
  - orchestrator
  - test-ops
  - test-engineer
  - oujiji-engineer
  - release-critic
skills:
  - test-validation
  - deterministic-tests
  - test-generation
  - coverage-matrix
  - emitter-driven-derivation
inputs:
  - change-contract and test-validation-contract
  - coverage matrix and probe list
  - full test diff
outputs:
  - quality-gate verdict
  - test-validation report and mutation evidence
  - prune log
verification: bun run test:validate, bun run test, bun run build, bun run emit:check re-run with verbatim output
---

# Workflow: Test Quality Gate

## Stages
1. **Freeze** — `orchestrator` declares the test change set frozen and supplies the `change.*` id, contract list, and diff; no further edits during the gate. Gate G1.
2. **Validate** — `test-ops` applies `test-validation`, runs `bun run test:validate`, and inspects `engine/oujiji/out/test-validation.json` for zero failed probes, invalid tests, and unlinked probes. Gate G2.
3. **Author** — `test-engineer` applies `test-generation` and `deterministic-tests` so every probe title is real, enabled, assertive, and deterministic; no assertion is weakened. Gate G3.
4. **Coverage** — `test-ops` applies `coverage-matrix` to confirm every requirement → test → success row is covered and no orphan test remains. Gate G4.
5. **Derive** — `oujiji-engineer` confirms emitted probe/report artifacts come from `emitter-driven-derivation`; no emitted file is hand-edited. Gate G5.
6. **Trap check** — `test-ops` mutates each probe's `expected` value, confirms `bun run test:validate` fails with the probe id, then restores it; `release-critic` witnesses. Gate G6.
7. **Verdict** — `release-critic` re-runs `bun run test:validate`, `bun run test`, `bun run build`, and `bun run emit:check`, then emits `pass` or `fail` with verbatim output. Gate G7.

## Gates
| Gate | Condition | Owner | On failure |
|---|---|---|---|
| G1 | Frozen change set and `change.*` id | orchestrator | Abort gate |
| G2 | Report shows 0 failed, invalid, or unlinked | test-ops | Return with probe id |
| G3 | Probe titles real, enabled, assertive, deterministic | test-engineer | Rewrite test |
| G4 | No coverage gap or orphan test | test-ops | Continue closure |
| G5 | Emitted artifacts derived, not hand-edited | oujiji-engineer | Regenerate via emitter |
| G6 | Mutated expected fails with probe id; restored passes | release-critic | Reject probe |
| G7 | Verdict evidence complete | release-critic | Emit `fail` |

## Rollback
On `fail`, unfreeze and route each failing probe, invalid test, or coverage gap to its owner; do not ship a partial pass. Restore any pruned test from the `change.*` id unless an equivalent or stronger probe-linked replacement and recorded prune reason exist; discard regenerated artifacts and re-derive only after a fresh `pass`.

## Success criteria
- `bun run test:validate` reports 0 failed probes, 0 invalid tests, 0 unlinked probes.
- Every probe mutation fails with its probe id and passes when restored.
- Every add, rename, or prune cites a `change.*` id with a recorded prune reason; no assertion weakened.
- `bun run test`, `bun run build`, and `bun run emit:check` pass; verdict is `pass` with verbatim evidence.
