---
name: docs-sync
description: Detects and fixes drift between docs, spine, and implementation.
inputs:
  - docs-contract
  - README.md, docs/README.md, docs/PLAN.md, docs/DESIGN.md, docs/Q*.md
  - spine and code facts
outputs:
  - synchronized docs
  - drift report
verification: bun run validate passes; all relative links resolve and ids match the spine.
---

# Skill: Docs Sync

## Goal
Keep prose truth consistent with the spine and implementation without changing sources of truth to hide a mismatch.

## Steps
1. Extract every stable id, command name, storage key, and claimed behavior from README, `docs/README`, `docs/PLAN`, `docs/DESIGN` and `docs/Q*`.
2. Compare against `design/registry.ludvig.json`, `src/lib/design.ts`, `src/lib/ethos.ts`, `src-tauri/src/lib.rs`, and `package.json` scripts.
3. Classify each mismatch as doc drift (fix the doc under a docs-contract), spine drift (route to spine-guardian), or code drift (route to the owning agent).
4. Update only the docs owned by docs-scribe; cite the contract id or test id that justifies each edit.
5. Preserve decision history: `docs/PLAN.md` decisions D1-D8 and `docs/Q1`-`docs/Q8` answers change only by explicit approved decision.
6. Normalize command blocks to `bun run test`, `bun run validate`, `bun run build`, `bun tauri dev|build`.
7. Check every relative link and every `topos://` example against the spine's surface ids.

## Checks
- Drift report lists source, stale claim, corrected claim, and authority for each change.
- No Greek display name introduced into visible chrome wording; stable English ids retained.
- No implemented feature described as planned, and no planned feature described as shipped.
