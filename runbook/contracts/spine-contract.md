---
name: spine-contract
description: Required shape for spine entries and cross-references.
---

# Contract: Spine Contract

## Shape
```json
{
  "id": "spine.node.flow.replay",
  "title": "Declare replay node in spine",
  "source": "docs/PLAN.md#canvas-and-runtime",
  "status": "proposed",
  "owner": "spine-guardian",
  "file": "design/registry.ludvig.json",
  "section": "nodes",
  "ids": ["flow.replay"],
  "references": ["src/lib/design.ts#SLUGS", "src/assets/design/registry.json"],
  "tests": ["test.spine.node.flow.replay.resolves"],
  "success": {
    "assertions": ["Node id unique", "All references resolve", "Mirror matches source"],
    "evidence": ["bun run validate", "bun run test"]
  }
}
```

## Fields
| Field | Required/Optional | Type | Rule |
|---|---|---|---|
| `id` | Required | string | Dotted identifier prefixed `spine.`. |
| `title` | Required | string | Structural change described plainly. |
| `source` | Required | string | Doc section or feature-contract authorizing the id. |
| `status` | Required | string | `proposed`, `approved`, `active`, `verified`, `superseded`. |
| `owner` | Required | string | `spine-guardian`. |
| `file` | Required | string | `design/registry.ludvig.json`, generated `spine.yaml`/`spine.json`, or mirror. |
| `section` | Required | string | One of shell, surfaces, nodes, tools, commands, policy, delight, chrome, theme. |
| `ids` | Required | array of string | Stable ids added, renamed, or removed. |
| `references` | Optional | array of string | Code/docs/mirror locations to recheck. |
| `tests` | Required | array of string | Validation test ids. |
| `success` | Required | object | Assertions and evidence commands. |

## Invariants
- Stable ids are unique across `surfaces`, `nodes`, `tools`, and `commands`.
- Capabilities and permissions are declarations; no spine edit grants runtime authority.
- `policy.ethos.default` remains `approval` and D5 `policy.limits` unchanged unless explicitly in scope.
- Every id change updates `design/features/` and `design/functions/` references when present.

## Validation rules
- `id` matches `^spine\.[a-z0-9]+(\.[a-z0-9]+)+$`.
- Spine ids match `^[a-z][a-z0-9]*(\.[a-z][a-z0-9]*)*$`.
- Generated mirrors must equal the source after normalization; no unsorted arrays.
- Evidence must include `bun run validate`; `bun run test` required when consumers changed.
