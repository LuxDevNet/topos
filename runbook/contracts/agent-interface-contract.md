---
name: agent-interface-contract
description: Required shape for an agent definition and its handoff.
---

# Contract: Agent Interface

## Shape
```json
{
  "id": "agent.test.engineer.v1",
  "title": "Test engineer agent interface",
  "source": "runbook/README.md",
  "status": "active",
  "owner": "orchestrator",
  "skills": ["deterministic-tests", "coverage-matrix", "test-generation"],
  "contracts": ["test-contract", "definition-of-success-contract"],
  "tests": ["test.runbook.agent.links"],
  "success": {
    "assertions": ["Frontmatter links resolve", "Handoff has a single next owner"],
    "evidence": ["npm run validate"]
  }
}
```

## Fields
| Field | Required/Optional | Type | Rule |
|---|---|---|---|
| `id` | Required | string | Dotted identifier prefixed `agent.`. |
| `title` | Required | string | Agent display name and version. |
| `source` | Required | string | `runbook/README.md` or an approved workflow. |
| `status` | Required | string | `draft`, `active`, `superseded`, `retired`. |
| `owner` | Required | string | Always `orchestrator` for agent definitions. |
| `skills` | Required | array of string | Skill ids that exist in `runbook/skills/`. |
| `contracts` | Required | array of string | Contract ids that exist in `runbook/contracts/`. |
| `tests` | Optional | array of string | Runbook consistency checks. |
| `success` | Required | object | Assertions and evidence commands. |

## Invariants
- One agent owns each path set; overlapping ownership must be named in the change-contract.
- Agent body contains Role, When to use, numbered Procedure, Definition of done, and Handoff.
- `release-critic` never authors the work it verifies.
- Every linked skill/contract file exists and is listed in `runbook/registry.json`.

## Validation rules
- `id` matches `^agent\.[a-z][a-z0-9]*(\.[a-z0-9]+)*$`.
- All `skills`/`contracts` values match ids in the registry's sorted arrays.
- `status` transitions to `superseded` with a replacement id rather than deleting the agent.
- Evidence must include `npm run validate` when the registry changes.
