---
name: test-validation-contract
description: Required shape for outcome probes, test-quality checks and test-ops changes.
---

# Contract: Test Validation

## Purpose

A passing test suite is not proof that tests assert the desired outcome. This contract defines an
independent validator that executes explicit outcome probes and inspects every test for quality.

## Outcome probe shape

```ts
{
  id: "emit.plan.detects-drift",
  desired: "An emitter returning different bytes is reported as an update.",
  tests: ["computes create/update/unchanged, sorted by path, with emitters invoked by id"],
  run() { /* call real production code with fixed inputs */ },
  expected: { statuses: ["update"], changed: 1 }
}
```

## Fields

| Field | Required | Rule |
|---|---|---|
| `id` | yes | Stable dotted id, unique per probe. |
| `desired` | yes | Plain-language outcome; no vague wording such as "works". |
| `tests` | yes | One or more exact existing `it`/`test` titles that exercise this outcome. |
| `run` | yes | Pure: fixed inputs, real production function, no fs/network/clock/random/env. |
| `expected` | yes | JSON-serializable value compared by canonical JSON string. |

## Validation rules

| Check | Requirement |
|---|---|
| Probe | Every probe passes; a wrong `expected` value fails the report. |
| Linkage | Every probe names at least one real, enabled test title. |
| Enabled | No `it.skip`, `it.only`, `it.todo`, `xit` or `fit` in the default suite. |
| Assertive | Every test body contains `expect(`, `assert(` or an `assert.*` call. |
| Deterministic | No `Date.now`, zero-arg `new Date()`, `Math.random`, `fetch`, `process.env` or timers in test bodies. |
| Trap | Changing a probe's expected value makes `bun run test:validate` fail. |

## Test-ops authority

`test-ops` may add, rename or prune tests only under a `change.*` contract. Pruning requires a
reason in `docs/issues.md` or `docs/todo.md`; assertions are never weakened to make a gate pass. Every
prune must be accompanied by an equivalent or stronger probe-linked test.

## Success

Assertions:
- `bun run test:validate` reports 0 failed probes, 0 invalid tests and 0 unlinked probes.
- Flipping a probe's `expected` value fails validation and names that probe id.
- `engine/oujiji/out/test-validation.json` is byte-identical across two runs on an unchanged tree.

Evidence commands:
- `bun run test:validate`
- `bunx vitest run engine/oujiji/src/test-validate.test.ts` (mutation-trap test)
- `bun run test`, `bun run validate`, `bun run build`, `bun run oujiji`, `bun run emit:check`
