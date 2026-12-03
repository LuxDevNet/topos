---
name: spine-validation
description: Validates spine structure, stable ids, and cross-references.
inputs:
  - design/registry.ludvig.json or generated spine
  - docs and code references
outputs:
  - validation result
  - orphan/duplicate id report
verification: bun run validate passes; no duplicate or unresolved stable id.
---

# Skill: Spine Validation

## Goal
Prove the spine is structurally sound and that every stable id used by docs, code, and generated artifacts resolves to exactly one declaration.

## Steps
1. Parse the spine JSON/YAML. Require `schema`, `id`, `label`, and `apiVersion` at the root; current in-repo values are `topos.registry/1`, `registry.topos`, `Topos spine`, `1`.
2. Verify `shell.slots` contains titlebar, navigation, bookmarksbar, ribbon, sidebar, main, sidepanel, bottombar.
3. Check uniqueness of ids in `surfaces`, `nodes`, `tools`, `commands`; check every `entry` path exists under `src/modules/` or is explicitly declared as future.
4. Verify `chrome.frequent[].surface` and `commands[].surface` resolve to a surface id or the declared shell id.
5. Cross-check `src/lib/design.ts` `SLUGS`, `src/assets/design/registry.json`, `docs/README.md` surface/tool lists, and `docs/PLAN.md` surfaces table against the spine.
6. Confirm `policy.ethos.default` is `approval`, `policy.limits` matches docs/PLAN.md D5, and `themeVariants` files exist in `design/`.
7. Record declarations as intent only; confirm no claim that a spine permission grants runtime authority (authority is `src/lib/ethos.ts`).

## Checks
- All ids unique and resolvable; no orphan references in `design/features/` or `design/functions/` when present.
- `bun run validate` exits 0.
- Any mismatch is reported with file path and exact id, never silently fixed.
