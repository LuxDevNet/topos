---
name: change-contract
description: Required shape for every repository change before implementation.
---

# Contract: Change Contract

## Shape
```json
{
  "id": "change.canvas.graph.replay.1",
  "title": "Add deterministic Canvas replay",
  "source": "feature.canvas.graph.replay",
  "status": "approved",
  "owner": "orchestrator",
  "files": ["src/lib/graph.ts", "src/lib/graph.test.ts", "docs/README.md"],
  "skills": ["repo-survey", "contract-first-feature", "deterministic-tests"],
  "contracts": ["feature-contract", "test-contract", "definition-of-success-contract"],
  "tests": ["test.canvas.graph.replay"],
  "success": {
    "assertions": ["Replay test passes twice", "Docs match spine", "No drift"],
    "evidence": ["bun run test", "bun run validate", "bun run build"]
  }
}
```

## Fields
| Field | Required/Optional | Type | Rule |
|---|---|---|---|
| `id` | Required | string | Dotted identifier prefixed `change.`, unique per change. |
| `title` | Required | string | What is changing and why, in plain language. |
| `source` | Required | string | Feature/test/docs/spine/token/ludvig contract id. |
| `status` | Required | string | `draft`, `approved`, `active`, `verified`, `superseded`, `retired`. |
| `owner` | Required | string | `orchestrator` or the single implementing agent. |
| `files` | Required | array of string | Exact files in scope; out-of-scope edits fail verification. |
| `skills` | Optional | array of string | Skill ids used by the change. |
| `contracts` | Required | array of string | Contract ids that must be satisfied. |
| `tests` | Required | array of string | Test ids required before completion. |
| `success` | Required | object | Assertions and evidence commands. |

## Invariants
- No file is modified before this contract exists and is `approved`.
- Every file in `files` belongs to one owning agent; mixed ownership requires separate work items.
- Sources of truth (spine, docs, Ludvig blobs) change only through their dedicated contracts.
- `success.evidence` always includes `bun run test` and `bun run validate`; add `cargo test --lib` for Rust changes.
- Verification is performed by `release-critic`, never by the author alone.

## Validation rules
- `id` matches `^change\.[a-z0-9]+(\.[a-z0-9]+)+$`.
- Every `files` path exists (or is explicitly marked as newly created in the body).
- Every `skills`/`contracts` value resolves in `runbook/registry.json`.
- No timestamp in the id or body; history is expressed through contract ids and status.
- `verified` requires a release-critic verdict with verbatim command output.
