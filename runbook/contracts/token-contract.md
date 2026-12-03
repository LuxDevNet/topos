---
name: token-contract
description: Required shape for a CSS custom property token change.
---

# Contract: Token Contract

## Shape
```json
{
  "id": "token.function.accent",
  "title": "Retune --function accent",
  "source": "docs/DESIGN.md#1-visual-driver-fidelity-borders",
  "status": "proposed",
  "owner": "ludvig-designer",
  "token": "--function",
  "values": {
    "wash": "#2b585e",
    "deep": "#84c4ba",
    "roses": "#7c5465"
  },
  "tests": ["test.token.function.contrast"],
  "success": {
    "assertions": ["Contrast >= 4.5 on surfaces", "Value applied in all three themes"],
    "evidence": ["bun run test", "bun run validate"]
  }
}
```

## Fields
| Field | Required/Optional | Type | Rule |
|---|---|---|---|
| `id` | Required | string | Dotted identifier prefixed `token.`. |
| `title` | Required | string | Token and intent in plain language. |
| `source` | Required | string | docs/DESIGN.md section or spine reference. |
| `status` | Required | string | `proposed`, `approved`, `active`, `verified`, `superseded`. |
| `owner` | Required | string | `ludvig-designer`. |
| `token` | Required | string | Starts with `--`; matches a key in a Ludvig blob. |
| `values` | Required | object | Map of theme name (`wash`, `deep`, `roses`) to value. |
| `tests` | Required | array of string | Deterministic token test ids. |
| `success` | Required | object | Assertions and evidence commands. |

## Invariants
- The token exists in every theme variant; a new token is added to all three in the same change.
- Empty string is inherit, not a missing value; no neon/high-saturation palette shift.
- Explicit user overrides in `src/lib/designCustom.ts` still win over derived saturation/opacity.
- Motion tokens stay aligned with spine `policy.motion.springPadding` (8px → 13px, 460ms).

## Validation rules
- `id` matches `^token\.[a-z0-9]+(\.[a-z0-9]+)+$`.
- `token` matches `^--[a-z][a-z0-9-]*$`.
- `values` keys are a subset of `wash`, `deep`, `roses`; missing keys must be justified in the body.
- Contrast assertions require deterministic test evidence; evidence includes `bun run test` and `bun run validate`.
