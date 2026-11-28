---
name: feature-contract
description: Required shape for any new surface, node, tool, or behavior.
---

# Contract: Feature Contract

## Shape
```json
{
  "id": "feature.canvas.graph.replay",
  "title": "Replay Canvas node events",
  "source": "docs/PLAN.md#canvas-and-runtime",
  "status": "proposed",
  "owner": "feature-architect",
  "surfaces": ["workspace.canvas"],
  "nodes": ["search.searxng", "output.result"],
  "grants": ["graph.run: declaration only; authority in src/lib/ethos.ts"],
  "tests": ["test.canvas.graph.replay"],
  "success": {
    "assertions": ["Node events replay in original order"],
    "evidence": ["bun run test", "bun run validate"]
  }
}
```

## Fields
| Field | Required/Optional | Type | Rule |
|---|---|---|---|
| `id` | Required | string | Lowercase dotted identifier, unique in the runbook. |
| `title` | Required | string | Plain-language name; no Greek display aliases. |
| `source` | Required | string | Existing doc/section or spine path; never a chat message. |
| `status` | Required | string | `proposed`, `approved`, `active`, `superseded`, or `retired`. |
| `owner` | Required | string | Agent id from `runbook/registry.json`. |
| `surfaces` | Required | array of string | Stable surface ids from `design/registry.ludvig.json`. |
| `nodes` | Required | array of string | Canvas node ids from spine `nodes` or explicitly new. |
| `grants` | Optional | array of string | Capability intent only; never an authority grant. |
| `tests` | Required | array of string | Test ids that must exist before completion. |
| `success` | Required | object | `assertions` (array) and `evidence` (array of runnable commands). |

## Invariants
- Every `surfaces`/`nodes` id resolves in the spine or is marked new with an owning agent.
- `grants` describe requested capabilities; runtime authority is decided by `src/lib/ethos.ts`.
- `success.assertions` is non-empty and each assertion is observable by a `tests` entry.
- `source` resolves to a real file/section in docs/README.md, docs/PLAN.md, docs/DESIGN.md, docs/Q*.md, or the spine.
- No implementation begins while `status` is `proposed`.

## Validation rules
- `id` matches `^[a-z][a-z0-9]*(\.[a-z][a-z0-9]*)+$`.
- `owner` matches an agent `id` in `runbook/registry.json`.
- `status` is one of the enumerated values; `superseded` requires a replacement id in the doc body.
- `tests` ids are unique and each appears in a test-contract.
- Evidence must include `bun run test` and `bun run validate` for code-bearing features.
