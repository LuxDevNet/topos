---
name: test-validation
description: Runs outcome probes and test-quality checks independently of a green test suite.
inputs:
  - test-validation-contract
  - outcome probes with exact test titles
  - test-validation report
outputs:
  - test-validation report
  - probe mutation evidence
  - prune log
verification: bun run test:validate reports zero failed probes, invalid tests, or unlinked probes; a wrong expected value fails with its probe id.
---

# Skill: Test Validation

## Goal
Prove that tests assert the desired outcome, not merely that the suite passes, by executing explicit probes and inspecting every test for quality.

## Steps
1. Run `bun run test:validate` and open `engine/oujiji/out/test-validation.json`; confirm the counts for failed probes, invalid tests, and unlinked probes are all zero.
2. Inspect each probe against `test-validation-contract`: stable dotted `id`, non-vague `desired`, one or more exact existing `it`/`test` titles in `tests`, a pure `run` with fixed inputs and no fs/network/clock/random/env, and a JSON-serializable `expected`.
3. To add a probe for a desired outcome, state the outcome in `desired`, copy the exact enabled test titles into `tests`, call the real production function with fixed inputs in `run`, and record the compared value in `expected`. Do not invent a title; it must match a real, enabled test exactly.
4. Prove the trap: change one probe's `expected` value, re-run `bun run test:validate`, and confirm the report fails naming that probe id; restore the correct value and confirm the report is green again.
5. Check linkage: every probe names at least one real, enabled test title; remove or retarget a probe whose titles no longer exist rather than weakening its assertions.
6. Check the suite itself: no `it.skip`, `it.only`, `it.todo`, `xit`, or `fit` in the default suite; every body contains `expect(`, `assert(`, or an `assert.*` call; no `Date.now`, zero-arg `new Date()`, `Math.random`, `fetch`, `process.env`, or timers.
7. Prune unlinked tests safely: only under a `change.*` contract, record the reason in `docs/issues.md` or `docs/todo.md`, and add an equivalent or stronger probe-linked test in the same change; never delete an assertion to clear a gate.
8. Re-run `bun run test:validate` after any probe or test edit, then confirm `bun run test`, `bun run build`, and `bun run emit:check` remain green.

## Checks
- Report shows 0 failed probes, 0 invalid tests, 0 unlinked probes.
- Every `tests` entry matches an exact, enabled test title in the default suite.
- Mutating a probe's `expected` value fails `bun run test:validate` with the probe id; restoring it passes.
- Every prune cites a `change.*` id, a recorded reason, and a replacement test; no assertion was weakened.
