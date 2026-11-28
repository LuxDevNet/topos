---
name: ludvig-contract
description: Required shape for Ludvig theme and layout artifacts.
---

# Contract: Ludvig Contract

## Shape
```json
{
  "id": "ludvig.theme.harmony",
  "title": "Align accents across theme variants",
  "source": "docs/DESIGN.md#4-ludvig-blob-conventions",
  "status": "proposed",
  "owner": "ludvig-designer",
  "blobs": [
    "design/theme.ludvig.json",
    "design/theme.deep.ludvig.json",
    "design/theme.roses.ludvig.json"
  ],
  "groups": ["theme.base", "theme.styling", "theme.typography"],
  "tests": ["test.ludvig.theme.parity"],
  "success": {
    "assertions": ["Cross-theme key sets match", "No hardcoded renderer color"],
    "evidence": ["bun run test", "bun run validate"]
  }
}
```

## Fields
| Field | Required/Optional | Type | Rule |
|---|---|---|---|
| `id` | Required | string | Dotted identifier prefixed `ludvig.`. |
| `title` | Required | string | Theme/layout change described plainly. |
| `source` | Required | string | docs/DESIGN.md section, spine `themeVariants`, or approved token-contract. |
| `status` | Required | string | `proposed`, `approved`, `active`, `verified`, `superseded`. |
| `owner` | Required | string | `ludvig-designer`. |
| `blobs` | Required | array of string | All affected canonical Ludvig blobs; include mirrors when regenerated. |
| `groups` | Required | array of string | Semantic groups touched. |
| `tests` | Required | array of string | Deterministic token tests. |
| `success` | Required | object | Assertions and evidence commands. |

## Invariants
- Only `--` CSS custom property keys; empty string means inherit; nested `gradient`/`pattern`/`opacity` stay structured.
- Theme variants remain harmonious: deeper washed teal, low saturation, no neon; `--function` shifts across wash → deep → roses.
- `codexTheme` mirrors the palette; `applyDesign()` remains idempotent starting from `applyTheme()`.
- Accessibility targets from docs/DESIGN.md §7 hold (AA ≥ 4.5, AAA ≥ 7, focus ring, 28px targets, reduced motion).

## Validation rules
- `id` matches `^ludvig\.[a-z0-9]+(\.[a-z0-9]+)+$`.
- Every `blobs` path exists; mirrors in `src/assets/design/` match canonical content.
- `walkTokens` in `src/lib/design.ts` discovers every emitted `--` key.
- No timestamp, random id, or absolute host path in any blob; output byte-stable across regenerations.
