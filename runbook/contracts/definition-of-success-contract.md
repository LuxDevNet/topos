---
name: definition-of-success-contract
description: Required shape for measurable task success.
---

# Contract: Definition of Success

## Shape
```json
{
  "id": "success.canvas.graph.replay",
  "title": "Canvas replay acceptance criteria",
  "source": "feature.canvas.graph.replay",
  "status": "approved",
  "owner": "feature-architect",
  "assertions": [
    "Node events replay in recorded order",
    "Unknown node id produces an error event"
  ],
  "tests": ["test.canvas.graph.replay"],
  "success": {
    "assertions": ["All listed assertions observed"],
    "evidence": ["bun run test", "bun run validate", "bun run build"]
  }
}
```

## Fields
| Field | Required/Optional | Type | Rule |
|---|---|---|---|
| `id` | Required | string | Dotted identifier prefixed `success.`. |
| `title` | Required | string | Short label for the acceptance set. |
| `source` | Required | string | Feature/change contract id or doc section. |
| `status` | Required | string | `draft`, `approved`, `verified`, `superseded`. |
| `owner` | Required | string | Agent that authored the criteria. |
| `assertions` | Required | array of string | One observable outcome per entry. |
| `tests` | Required | array of string | Test ids proving the assertions. |
| `success` | Required | object | Canonical machine-read block: `assertions` and `evidence`. |

## Invariants
- Each `assertions` entry maps to at least one `tests` id or a documented acceptance step.
- `success.evidence` contains runnable commands, never "reviewed manually" alone.
- No assertion depends on live network, current date, random input, or subjective taste.
- Code-bearing work must include `bun run test` and `bun run validate` in evidence.

## Validation rules
- `id` matches `^success\.[a-z0-9]+(\.[a-z0-9]+)+$`.
- `status: verified` requires a release-critic verdict recorded in the body.
- Assertion text must be copied verbatim into the coverage matrix.
- Evidence commands must exist in `package.json` scripts or be documented shell commands.
