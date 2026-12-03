---
name: coverage-matrix
description: Maps requirements to tests, success assertions, and status.
inputs:
  - feature-contract and definition-of-success
  - existing tests
outputs:
  - coverage matrix
  - gap list
verification: No requirement lacks a test and no test lacks a requirement.
---

# Skill: Coverage Matrix

## Goal
Make coverage auditable at the requirement level rather than at the file or line level.

## Steps
1. List every requirement from the contract's `success.assertions` as one row, preserving the assertion text verbatim.
2. For each row assign: requirement id, source reference, test id from the contract's `tests`, implementing agent owner, and status (`planned`, `implemented`, `passing`, `blocked`).
3. Verify the test id resolves to a real test in `src/**/*.test.ts` or a Rust `#[test]`; mark `planned` until it does.
4. Verify the test actually asserts the row's outcome by reading the test body; a passing unrelated test is not coverage.
5. Add rows for cross-cutting requirements: spine id resolution, token contrast/parity, Ethos grant behavior, IPC typed shapes, D5 resource limits.
6. Flag gaps with an owner and a target workflow; feed them to `coverage-gap-closure`.
7. Recheck after each implementation pass and attach fresh `bun run test` / `bun run validate` output.

## Checks
- Matrix row count equals assertion count; no duplicate requirement ids or test ids without an explicit shared-purpose note.
- Every `blocked` row has a reason and an owning agent.
- `passing` rows cite command output from the current run, not a prior report.
