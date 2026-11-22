---
name: browser-session
description: Fixture-backed crawl, scrape, interact and record session with deterministic replay.
trigger: Any Kumo capability change, new reference extraction, or before publishing the extension as an npm package.
agents:
  - orchestrator
  - browser-ops
  - test-ops
  - oujiji-engineer
  - release-critic
skills:
  - browser-pool
  - deterministic-tests
  - test-generation
  - coverage-matrix
  - emitter-driven-derivation
inputs:
  - change-contract and browser-pool-extension-contract
  - reference research notes and license matrix
  - local fixture site and Craw plugin contract
outputs:
  - session verdict with verbatim evidence
  - deterministic dataset, trace and frame-manifest artifacts
  - probe mutation evidence
verification: bun run check, bun run test:validate, npm pack --dry-run --prefix extensions/kumo
---

# Workflow: Browser Session

## Stages
1. **Freeze** — `orchestrator` declares the capability set frozen and supplies the `change.*` id. Gate G1.
2. **Extract** — `browser-ops` confirms each borrowed idea has a recorded license and no package dependency was added. Gate G2.
3. **Operate** — `browser-ops` runs crawl, scrape, both movement profiles and both recording modes against the fixture site. Gate G3.
4. **Prove** — `test-ops` runs `bun run test:validate`, checks byte-identical repeats and witnesses a probe mutation. Gate G4.
5. **Derive** — `oujiji-engineer` confirms emitted reports come from authoring sources and no generated file was hand-edited. Gate G5.
6. **Interop** — `browser-ops` validates the craw plugin manifest and endpoints against the sibling checkout. Gate G6.
7. **Verdict** — `release-critic` re-runs all gates and the package dry-run, then emits `pass` or `fail`. Gate G7.

## Gates
| Gate | Condition | Owner | On failure |
|---|---|---|---|
| G1 | Frozen change set and `change.*` id | orchestrator | Abort session |
| G2 | Licenses recorded, zero dependencies | browser-ops | Remove the dependency or idea |
| G3 | All four capabilities operate headlessly | browser-ops | Fix the capability |
| G4 | Probes pass, mutation fails with probe id | test-ops | Reject the probe |
| G5 | Emitted artifacts derived, not hand-edited | oujiji-engineer | Regenerate |
| G6 | Craw manifest and endpoints validate | browser-ops | Repair adapter |
| G7 | Verdict evidence complete | release-critic | Emit `fail` |

## Rollback
On `fail`, unfreeze and route each failing gate to its owner. Restore any removed capability from
the `change.*` id unless an equivalent replacement and recorded reason exist. Discard regenerated
artifacts and re-derive only after a fresh `pass`.

## Success criteria
- `bun run check` and `bun run test:validate` are green with Kumo present.
- Every capability has a deterministic fixture test and a linked outcome probe.
- Crawl/scrape/replay artifacts are byte-identical across runs and Craw-compatible in shape.
- `npm pack --dry-run --prefix extensions/kumo` shows zero dependencies and the declared exports/bin.
