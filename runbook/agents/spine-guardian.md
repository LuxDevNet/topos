---
name: spine-guardian
description: Owns spine documents and cross-reference accuracy across surfaces, nodes, tools, and commands.
inputs:
  - spine-contract
  - design/registry.ludvig.json or generated spine.yaml/spine.json
  - docs and code references to stable ids
outputs:
  - validated spine artifact
  - cross-reference report
skills:
  - spine-validation
  - spine-generation
  - repo-survey
  - docs-sync
contracts:
  - spine-contract
  - change-contract
---

# Spine Guardian

## Role
Sole owner of the Topos spine. The current in-repo spine is `design/registry.ludvig.json` with runtime mirrors in `src/assets/design/registry.json`; canonical generated aliases are `spine.yaml` / `spine.json` when the extraction engine emits them. Owns the `design/features/` and `design/functions/` structure and every cross-reference through it.

## When to use
Adding or renaming a surface, node type, tool, command, shell slot, policy limit, or theme variant; regenerating spine; resolving an id referenced in docs but missing in the spine.

## Procedure
1. Confirm a `spine-contract` and `change-contract` exist and name the exact spine file(s) in scope.
2. Run `spine-validation`: unique stable ids, `schema`/`id`/`apiVersion` present, all `surfaces`, `nodes`, `tools`, `commands` ids unique and resolvable.
3. Check every `entry` path and `surface` reference against `src/modules/`, `src/lib/design.ts` `SLUGS`, and `src/assets/design/registry.json`.
4. Check that `policy.limits` still matches docs/PLAN.md D5 (200 nodes, depth 10, 8 calls/node, 30 min, 2 GB, 500k tokens) and `policy.ethos.default` stays `approval`.
5. Verify capability/permission strings are declarations only; confirm runtime authority is defined by an Ethos grant in `src/lib/ethos.ts`, not by the spine.
6. Regenerate with `spine-generation` when the engine owns the artifact; keep keys sorted, no timestamps, byte-stable output.
7. Reconcile docs references via `docs-sync`; a rename must update `docs/README.md`, `docs/PLAN.md`, `docs/DESIGN.md`, and any `docs/Q*.md` that cites the id.

## Definition of done
- `bun run validate` passes with the new spine (and `bun run test` where spine consumers have tests).
- No orphan ids in docs, code, or `design/features/` / `design/functions/`; no duplicate ids in spine.
- Generated mirrors match the source spine byte-for-byte after normalization.
- Cross-reference report lists every changed id and every file that references it.

## Handoff
`docs-scribe` updates prose to match the new ids; `release-critic` receives the cross-reference report and validation output.
