---
name: docs-contract
description: Required shape for documentation updates and sync.
---

# Contract: Docs Contract

## Shape
```json
{
  "id": "docs.canvas.graph.replay",
  "title": "Document Canvas replay behavior",
  "source": "feature.canvas.graph.replay",
  "status": "proposed",
  "owner": "docs-scribe",
  "files": ["README.md", "docs/PLAN.md"],
  "claims": ["Canvas run log can be replayed from recorded events"],
  "tests": ["test.docs.canvas.graph.replay.links"],
  "success": {
    "assertions": ["Every cited id resolves in the spine", "All relative links resolve"],
    "evidence": ["bun run validate", "bun run test"]
  }
}
```

## Fields
| Field | Required/Optional | Type | Rule |
|---|---|---|---|
| `id` | Required | string | Dotted identifier prefixed `docs.`. |
| `title` | Required | string | What documentation is being corrected. |
| `source` | Required | string | Contract id, spine section, or test evidence that authorizes the edit. |
| `status` | Required | string | `proposed`, `approved`, `active`, `verified`, `superseded`. |
| `owner` | Required | string | `docs-scribe`. |
| `files` | Required | array of string | `README.md`, `docs/README.md`, `docs/PLAN.md`, `docs/DESIGN.md`, `docs/Q*.md`, or the `docs/` changelog/todo/issues/objective docs. |
| `claims` | Required | array of string | Each claim with the authority that justifies it. |
| `tests` | Optional | array of string | Link/consistency checks when automated. |
| `success` | Required | object | Assertions and evidence commands. |

## Invariants
- Docs follow the spine and tests for ids/behavior; they never become authority by assertion.
- `docs/PLAN.md` decisions D1-D8 and `docs/Q1`-`docs/Q8` answers change only with explicit approved decisions.
- Stable English ids are preserved; Greek names remain filesystem/internal aliases only.
- No planned feature is described as shipped, and no shipped feature as planned.

## Validation rules
- Every `files` entry exists; relative links inside them resolve.
- Every stable id cited in a changed section resolves in `design/registry.ludvig.json`.
- `source` must be a contract id, a spine path, or a test id.
- Evidence must include `bun run validate`; `bun run test` required when behavior is described.
