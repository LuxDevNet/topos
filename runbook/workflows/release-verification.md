---
name: release-verification
description: Independent pre-release verification and verdict.
trigger: Any change ready to ship, installer build, or scheduled pre-release check.
agents:
  - release-critic
  - orchestrator
  - spine-guardian
  - docs-scribe
  - test-engineer
  - tauri-bridge
skills:
  - spine-validation
  - docs-sync
  - deterministic-tests
  - tauri-command-audit
  - performance-budget
  - ludvig-token-audit
inputs:
  - change-contract and success blocks
  - coverage matrix and gate log
  - full diff
outputs:
  - release verdict
  - evidence log
  - drift report
verification: All checks re-run independently with verbatim output
---

# Workflow: Release Verification

## Stages
1. **Freeze** — `orchestrator` declares the change set frozen and supplies the contract list and diff; no further edits during verification. Gate G1.
2. **Structural check** — `release-critic` validates `runbook/registry.json`, spine, and runtime mirrors; `spine-guardian` confirms id resolution. Gate G2.
3. **Docs check** — `docs-scribe` supplies the sync report; `release-critic` verifies README/PLAN/Q* claims against the spine and code. Gate G3.
4. **Design check** — `ludvig-token-audit` results confirmed: parity, contrast, reduced motion, no hardcoded colors. Gate G4.
5. **Code check** — re-run `bun run test` twice, `bun run validate`, `bun run build`, and `cd src-tauri && cargo test --lib` when Rust changed; `tauri-command-audit` for IPC. Gate G5.
6. **Budget check** — `performance-budget` confirms D5 limits and timeouts; no new network/clock dependency. Gate G6.
7. **Verdict** — `release-critic` emits `pass` or `fail` with verbatim output and an empty or linked drift report. Gate G7.

## Gates
| Gate | Condition | Owner | On failure |
|---|---|---|---|
| G1 | Frozen change set and contract list | orchestrator | Abort verification |
| G2 | Registry valid; spine and mirrors clean | release-critic | Return to spine-guardian |
| G3 | Docs claims match reality | release-critic | Return to docs-scribe |
| G4 | Token audit clean | release-critic | Return to ludvig-designer |
| G5 | All commands green, test repeat stable | release-critic | Return to owner |
| G6 | Resource budgets enforced | release-critic | Return to owner |
| G7 | Evidence log complete | release-critic | Emit `fail` |

## Rollback
On `fail`, unfreeze and route each drift item to its contract owner; do not ship a partial pass. If an installer was built from the failed change, discard that artifact and rebuild only after a fresh `pass`.

## Success criteria
- Evidence log contains `bun run test` (twice), `bun run validate`, `bun run build`, and Rust tests when applicable.
- Drift report empty; all gates pass; verdict is `pass`.
- Release notes/changelog entries reference contract ids and test ids.
