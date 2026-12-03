---
name: spine-generation
description: Regenerates deterministic spine artifacts from canonical sources.
inputs:
  - spine-contract
  - canonical surface/node/tool/command declarations
outputs:
  - spine.yaml/spine.json or registry artifact
  - generation diff
verification: Byte-stable regeneration and spine-validation pass.
---

# Skill: Spine Generation

## Goal
Regenerate the spine from canonical declarations with no drift, no invented authority, and no nondeterministic content.

## Steps
1. Confirm the `spine-contract` names the canonical source for each section: shell slots, surfaces, nodes, tools, commands, policy, delight, theme variants.
2. Read declarations from `design/registry.ludvig.json`, `src/lib/design.ts`, `docs/README.md`, and `docs/PLAN.md` decisions; reconcile conflicts through the contract, not by guessing.
3. Emit stable keys in a fixed order (`schema`, `id`, `label`, `apiVersion`, `theme`, `themeVariants`, `driver`, `naming`, `chrome`, `shell`, `surfaces`, `nodes`, `tools`, `commands`, `policy`, `delight`).
4. Sort declaration maps and any array of ids alphabetically; keep LF endings and a trailing newline.
5. Preserve `policy.ethos.default: "approval"` and D5 `policy.limits` unless a contract explicitly changes them.
6. Never convert a capability or permission declaration into an Ethos grant; grants remain in `src/lib/ethos.ts`.
7. Regenerate twice and compare bytes; run `spine-validation` and `bun run validate`, then hand the diff to `spine-guardian`.

## Checks
- No timestamp, random id, absolute path, or unsorted array in output.
- All ids unique and resolvable; runtime mirror `src/assets/design/registry.json` matches after normalization.
- Diff contains only contract-approved ids and values.
