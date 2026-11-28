---
name: contract-first-feature
description: Creates a feature contract before any implementation work.
inputs:
  - request
  - sources of truth
outputs:
  - feature-contract draft
verification: Contract has all required fields and cites a real source; no code changed.
---

# Skill: Contract First Feature

## Goal
Ensure every feature is described once, in a stable machine-readable shape, before any file is edited.

## Steps
1. Run `repo-survey` and load docs/README.md, docs/PLAN.md, docs/DESIGN.md, relevant docs/Q*.md, and the spine.
2. Choose a stable dotted `id` prefixed with the affected area (e.g. `feature.canvas.graph.replay`); keep lowercase letters, digits, and dots.
3. Write `title` in plain language; set `source` to a real file/section such as `docs/PLAN.md#canvas-and-runtime` or `design/registry.ludvig.json#nodes`.
4. Set `status` to `proposed` until approved; `owner` to the single agent id responsible for implementation.
5. List affected `surfaces` and `nodes` using ids that resolve in the spine; record needed capabilities as `grants` intent, never as authority.
6. Populate `tests` with planned test ids and `success` with measurable assertions and evidence commands (`bun run test`, `bun run validate`, and Rust tests when applicable).
7. Route the draft through `orchestrator`; do not open source files in this skill.

## Checks
- Required fields `id`, `title`, `source`, `status`, `owner`, `tests`, `success` are present and non-empty.
- `source` resolves to an existing path/section; every referenced spine id resolves or is explicitly marked new with an owner.
- `success` contains no subjective wording such as "looks good" without a measurable assertion.
