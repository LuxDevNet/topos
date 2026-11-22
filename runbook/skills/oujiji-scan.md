---
name: oujiji-scan
description: Scans engine/oujiji sources and verifies deterministic generated artifacts.
inputs:
  - engine/oujiji sources
  - generated artifact targets
outputs:
  - generator/artifact inventory
  - byte-stability report
verification: Two regenerations are byte-identical; no timestamps or host paths in artifacts.
---

# Skill: Oujiji Scan

## Goal
Inventory the extraction/generation engine and prove that its outputs are reproducible before any artifact is trusted.

## Steps
1. Enumerate `engine/oujiji/` sources, extractors, generators, config, and target paths. If `engine/` is absent, report absence and use `runbook/registry.json` as the only generated-index reference.
2. For each generator, record canonical source → generated target: spine (`spine.yaml`/`spine.json`, `design/registry.ludvig.json`), docs, `design/features/`, `design/functions/`, Ludvig mirrors (`src/assets/design/`).
3. Hash each current artifact and record key/array ordering, line endings, and trailing newline.
4. Regenerate to a scratch location without overwriting sources of truth; compare bytes against the current artifact.
5. Scan artifacts for timestamps, random ids, absolute machine paths (`Z:\`, `/Users/`), and unsorted arrays.
6. Verify every generated id resolves in the canonical spine and every generated doc link resolves.
7. Produce a diff report and route each target to its owning agent for acceptance.

## Checks
- Byte-identical regeneration across two runs; LF endings and trailing newline present.
- No host-specific or time-specific content; no generated file is listed as a source of truth.
- Diff report names exactly the contract-approved targets.
