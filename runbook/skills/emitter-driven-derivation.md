---
name: emitter-driven-derivation
description: Derives spine, ludvig, docs and engine spec artifacts from authoring sources with Oujiji emitters.
inputs:
  - authoring sources (registry, theme blobs, human docs, engine sources)
  - engine/oujiji/config.json
  - an approved change.* id
outputs:
  - derived spine/ludvig indexes
  - fenced doc status regions and append-only changelog rows
  - engine/oujiji/spec.json
verification: Emit check is clean; two writes are byte-identical; no derived file is hand-edited.
---

# Skill: Emitter-Driven Derivation

## Goal
Replace hand-maintained mirrors with pure derivations so a source of truth can change once and every dependent artifact follows deterministically.

## Steps
1. Identify the authoring source for the desired change. Never edit a derived artifact to fix content.
2. Confirm the target path is listed in the owning emitter's `outputs` in `engine/oujiji/src/emit-*.ts`.
3. Open a `change-contract` with an id matching `change.<domain>.<n>`, listing the source files and the emitted paths.
4. Change the authoring source only. Run `bunx vitest run engine/oujiji/src` for the touched emitter.
5. Preview with `bun run emit:check`; read the path + line diff, not just the count.
6. Apply with `bun run oujiji:emit -- --write --change <change-id>`.
7. Run `bun run oujiji` to refresh the aggregation snapshot, then accept the baseline only if the delta is intended: `bun run oujiji:accept`.
8. Confirm a second `bun run emit:check` reports zero drift.

## Checks
- Every emitted file carries the generated marker (JSON/YAML use a `notice` field; YAML also uses a comment).
- Fenced `<!-- oujiji:begin status -->` regions are the only bytes replaced in human-authored docs.
- Arrays and object keys are sorted; no timestamps, random ids, environment values or absolute paths appear.
- `bun run test`, `bun run validate`, `bun run oujiji`, `bun run emit:check` and `bun run build` pass.
