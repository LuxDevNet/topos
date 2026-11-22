---
name: workflow-contract
description: Required shape for a workflow definition and gates.
---

# Contract: Workflow Contract

## Shape
```json
{
  "id": "workflow.feature.to.launch.v1",
  "title": "Feature to launch workflow",
  "source": "runbook/README.md#the-four-phase-loop",
  "status": "active",
  "owner": "orchestrator",
  "stages": ["discover", "specify", "implement", "verify"],
  "gates": ["G1", "G2", "G3", "G4", "G5", "G6"],
  "tests": ["test.runbook.workflow.gates"],
  "success": {
    "assertions": ["Every stage has an exit gate", "Rollback names exact files"],
    "evidence": ["npm run validate"]
  }
}
```

## Fields
| Field | Required/Optional | Type | Rule |
|---|---|---|---|
| `id` | Required | string | Dotted identifier prefixed `workflow.`. |
| `title` | Required | string | Workflow name. |
| `source` | Required | string | `runbook/README.md` section or approved agent request. |
| `status` | Required | string | `draft`, `active`, `superseded`, `retired`. |
| `owner` | Required | string | `orchestrator`. |
| `stages` | Required | array of string | Ordered stages from the four-phase loop. |
| `gates` | Required | array of string | Gate ids with condition, owner, and failure route. |
| `tests` | Optional | array of string | Runbook consistency checks. |
| `success` | Required | object | Assertions and evidence commands. |

## Invariants
- Stages are ordered `discover → specify → implement → verify`; a workflow may split a phase but never skip it.
- Every gate has a condition, an owner agent, and an explicit on-failure route.
- Every workflow defines rollback and success criteria in its body.
- All `agents` and `skills` in the workflow frontmatter resolve in the registry.

## Validation rules
- `id` matches `^workflow\.[a-z][a-z0-9]*(\.[a-z0-9]+)*$`.
- Gate ids are unique within the workflow and follow `G<n>` ordering.
- Rollback must name file categories or artifacts, never "undo manually".
- Evidence must include `npm run validate` when runbook files change.
