---
name: test-generation
description: Generates tests from contracts and the coverage matrix.
inputs:
  - feature-contract, test-contract, coverage matrix
outputs:
  - test files and registered test ids
verification: Generated tests run under bun run test and satisfy their contract rows.
---

# Skill: Test Generation

## Goal
Derive tests directly from declared contracts so code cannot drift away from the promised behavior.

## Steps
1. Read each coverage-matrix row and its source contract; determine the smallest observable unit (pure function, IPC shape, token value, spine id).
2. Map to a test location: `src/lib/*.test.ts` for pure logic, module-level tests for UI state, `src-tauri/src/lib.rs` `#[test]` for Rust parsers/decoders.
3. Apply `deterministic-tests` rules while writing: fixtures, stubs, frozen clock, no network.
4. Name tests with a stable id matching the contract's `tests` array; include a short comment citing the contract id.
5. Cover the negative path too: missing Ethos grant denies authority, unknown node kind errors, invalid token key is ignored, malformed search HTML falls through to the next provider.
6. Run the new tests in isolation, then `bun run test` and `bun run validate` in full.
7. Update the matrix status from `planned` to `passing` only after the full suite is green.

## Checks
- Every contract test id exists exactly once in test output.
- No generated test asserts implementation trivia instead of the success assertion.
- Coverage matrix and contract `tests` arrays remain in sync.
