---
name: doc-spine-drift
description: Detect and repair documentation and spine drift.
trigger: Docs cite an id or behavior that the spine or code does not have, or vice versa.
agents:
  - orchestrator
  - docs-scribe
  - spine-guardian
  - release-critic
skills:
  - docs-sync
  - spine-validation
  - docs-generation
  - spine-generation
inputs:
  - drift report or mismatched doc/spine pair
  - README.md, docs/README.md, docs/PLAN.md, docs/DESIGN.md, docs/Q*.md
outputs:
  - corrected docs or spine
  - drift report
verification: Full consistency check passes
---

# Workflow: Doc–Spine Drift

## Stages
1. **Detect** — `orchestrator` records the exact conflicting claim, file, and id; open a `docs-contract` or `spine-contract`. Gate G1.
2. **Classify** — `docs-scribe` and `spine-guardian` agree which side is canonical: spine structure wins for ids; approved decisions in `docs/PLAN.md`/`docs/Q*` win for intent; tests win for behavior. Gate G2.
3. **Repair** — the owning agent updates only its side using `docs-generation` or `spine-generation`; regenerate mirrors, never hand-edit both. Gate G3.
4. **Re-check** — run `spine-validation` and `docs-sync` across all id citations; confirm no second mismatch introduced. Gate G4.
5. **Verify** — `release-critic` compares docs, spine, and runtime mirrors; `bun run test` and `bun run validate` must pass. Gate G5.

## Gates
| Gate | Condition | Owner | On failure |
|---|---|---|---|
| G1 | Conflict recorded with file, id, and source | orchestrator | Request more detail |
| G2 | Canonical side agreed and written into contract | both owners | Escalate to orchestrator |
| G3 | Only canonical side changed; mirrors regenerated | owning agent | Revert edit |
| G4 | Zero orphan/duplicate ids | spine-guardian | Re-run repair |
| G5 | Independent verdict pass | release-critic | Reopen contract |

## Rollback
Restore the prior doc or spine file from the contract's file list; regenerate dependent artifacts from the restored source. If the spine itself was wrong, mark the affected ids `superseded` rather than deleting historical references.

## Success criteria
- Every stable id in README, `docs/README`, `docs/PLAN`, `docs/DESIGN` and `docs/Q*` resolves in the spine.
- Runtime mirrors in `src/assets/design/` match the canonical spine.
- `bun run validate` and `bun run test` pass; drift report is empty.
