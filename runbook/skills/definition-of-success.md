---
name: definition-of-success
description: Writes measurable success assertions and evidence commands.
inputs:
  - contract draft
  - acceptance criteria from user
outputs:
  - success block
verification: Every assertion is observable and every evidence command is runnable.
---

# Skill: Definition of Success

## Goal
Replace vague completion claims with a versioned `success` object that any agent or platform can evaluate identically.

## Steps
1. Extract explicit and implied acceptance criteria from the request and its `source` document.
2. Write one assertion per criterion using observable outcomes: an id resolves, a test passes, a token contrast value holds, a command returns a typed shape.
3. Attach evidence to each assertion: a test id from `tests`, a command (`bun run test`, `bun run validate`, `bun run build`, `cd src-tauri && cargo test --lib`), or a generated artifact diff.
4. Include at least one deterministic automated check and, for user-facing change, one documented acceptance step from README/DESIGN checklists.
5. For spine/token work, include a no-drift assertion verified by `spine-validation` or `ludvig-token-audit`.
6. For Rust/IPC work, include a typed-shape assertion checked by `tauri-command-audit`.
7. Set `status` transitions explicitly: proposed → approved → active → verified, with the verifier named in the contract evidence.

## Checks
- `success.assertions` is a non-empty array; `success.evidence` is a non-empty array of runnable commands or artifact paths.
- No assertion depends on live network, wall-clock time, or subjective judgment.
- `bun run test` and `bun run validate` appear in evidence for every code-bearing change.
