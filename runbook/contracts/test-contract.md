---
name: test-contract
description: Required shape for a deterministic test and its evidence.
---

# Contract: Test Contract

## Shape
```json
{
  "id": "test.canvas.graph.replay",
  "title": "Canvas replay preserves node event order",
  "source": "feature.canvas.graph.replay",
  "status": "planned",
  "owner": "test-engineer",
  "file": "src/lib/graph.test.ts",
  "target": "src/lib/graph.ts",
  "fixtures": ["inline: fixed event array"],
  "tests": ["test.canvas.graph.replay.order"],
  "success": {
    "assertions": ["Events ordered by node index with no dropped status"],
    "evidence": ["bun run test", "bun run test", "bun run validate"]
  }
}
```

## Fields
| Field | Required/Optional | Type | Rule |
|---|---|---|---|
| `id` | Required | string | Stable test id referenced by feature/change contracts. |
| `title` | Required | string | Behavior under test, not implementation detail. |
| `source` | Required | string | Contract id or requirement that demands the test. |
| `status` | Required | string | `planned`, `implemented`, `passing`, `blocked`, `retired`. |
| `owner` | Required | string | Usually `test-engineer`. |
| `file` | Required | string | `src/**/*.test.ts` or `src-tauri/src/lib.rs`. |
| `target` | Required | string | Source module under test. |
| `fixtures` | Optional | array of string | Inline or local fixtures; no remote data. |
| `tests` | Required | array of string | Concrete test case ids emitted in test output. |
| `success` | Required | object | Assertions and repeated evidence commands. |

## Invariants
- The test fails when the behavior is absent and passes only when the success assertion holds.
- Default tests use no network, wall-clock, random value, or cross-test state; Rust `live_search` stays ignored.
- `file` is inside `src/` or the Rust lib; no generated file is tested as a source of truth.
- Every `tests` id appears in exactly one test-contract.

## Validation rules
- `id` matches `^test\.[a-z0-9]+(\.[a-z0-9]+)+$`.
- `source` resolves to an existing contract id or requirement path.
- `passing` requires two identical green `bun run test` runs in evidence.
- Vitest tests must be discovered by `vitest.config.ts` (`src/**/*.test.ts`, `globals: false`).
