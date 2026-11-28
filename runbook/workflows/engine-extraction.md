---
name: engine-extraction
description: Deterministic extraction and regeneration via engine/oujiji.
trigger: Change to engine/oujiji extractors/generators or to a generated artifact (spine.yaml/spine.json, features/functions structure, generated docs, Ludvig mirrors).
agents:
  - orchestrator
  - oujiji-engineer
  - spine-guardian
  - docs-scribe
  - ludvig-designer
  - test-engineer
  - release-critic
skills:
  - oujiji-scan
  - spine-generation
  - docs-generation
  - ludvig-generation
  - deterministic-tests
inputs:
  - change-contract naming generator and targets
  - engine/oujiji sources and current artifacts
outputs:
  - regenerated deterministic artifacts
  - generation diff and byte-stability report
  - release verdict
verification: Two regenerations byte-identical and all owner reviews accepted
---

# Workflow: Engine Extraction

## Stages
1. **Inventory** — `oujiji-engineer` runs `oujiji-scan` to map sources, generators, and targets; open a `change-contract` per target group. Gate G1.
2. **Baseline** — hash current artifacts and record ordering, line endings, and trailing newlines; confirm which canonical source owns each artifact. Gate G2.
3. **Change** — modify only `engine/oujiji/` sources under the contract; generators emit sorted keys/arrays, LF, trailing newline, and no timestamps. Gate G3.
4. **Regenerate** — run generation twice to scratch locations; outputs must be byte-identical and differ from baseline only in contract-approved ways. Gate G4.
5. **Review** — `spine-guardian` accepts spine/features/functions diffs, `docs-scribe` accepts docs, `ludvig-designer` accepts token/layout mirrors; `test-engineer` adds generator regression fixtures. Gate G5.
6. **Verify** — `bun run test`, `bun run validate`, and `release-critic` independent check; confirm generated ids resolve and no host-specific path leaked. Gate G6.

## Gates
| Gate | Condition | Owner | On failure |
|---|---|---|---|
| G1 | Generator and targets named in contract | orchestrator | No generation |
| G2 | Baseline hashes recorded | oujiji-engineer | Re-run scan |
| G3 | Only engine sources changed | oujiji-engineer | Revert |
| G4 | Byte-stable, sorted, timestamp-free output | oujiji-engineer | Fix generator |
| G5 | All three owners accepted their diffs | spine-guardian / docs-scribe / ludvig-designer | Reject artifacts |
| G6 | Independent verdict pass | release-critic | Return to generator |

## Rollback
Restore all generated artifacts from baseline hashes together, then revert the engine source change. Never edit a generated file directly as a fix; regenerate from the canonical source after correcting the generator.

## Success criteria
- Two consecutive generations are byte-identical; diff report matches contract scope exactly.
- Generated ids resolve in the canonical spine; generated links resolve; no timestamp or absolute host path.
- `bun run test`, `bun run validate`, and owner reviews all pass; verdict is `pass`.
