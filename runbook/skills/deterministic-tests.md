---
name: deterministic-tests
description: Produces flake-free tests with no network, clock, or random dependence.
inputs:
  - test-contract
  - fixtures and stub strategy
outputs:
  - deterministic tests
  - repeat-run evidence
verification: Two consecutive bun run test runs are identical; no live network or clock in default tests.
---

# Skill: Deterministic Tests

## Goal
Make the default suite fast, isolated, and reproducible across machines and agents.

## Steps
1. Use `vitest.config.ts` conventions: jsdom environment, `vitest.setup.ts` setup, `globals: false`, tests under `src/**/*.test.ts` with explicit `vitest` imports.
2. Stub every boundary: `fetch`/`invoke` through `vi.fn()`, Tauri calls via a local mock, `localStorage` reset in `beforeEach`, and file dialogs replaced with fixtures.
3. Freeze time with `vi.useFakeTimers()` and `vi.setSystemTime(new Date("2026-01-01T00:00:00Z"))`; never read `Date.now()` or `new Date()` unseeded in assertions.
4. Replace randomness with fixed seeds or injected generators; avoid unordered iteration over object keys when output is compared.
5. Use existing fixtures and vocabulary: `SearchResult` fields from `src/lib/types.ts`, note records from `src/lib/storage.ts`, `CanvasGraph` nodes/edges from `src/lib/graph.ts`, grants from `src/lib/ethos.ts`.
6. For Rust, add `#[test]` cases in `src-tauri/src/lib.rs` using inline HTML strings; keep `live_search` marked `#[ignore]`.
7. Run `bun run test` twice and `bun run validate`; record both outputs. Investigate any ordering dependence (`test.sequence.shuffle` is not a fix).

## Checks
- No `fetch(`, `axios`, real timer, `Math.random()`, or unignored network test in default suite.
- Two runs produce the same test count, names, and pass/fail set.
- Every test id in the contract appears in the output; no default test is skipped.
