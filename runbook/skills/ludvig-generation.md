---
name: ludvig-generation
description: Regenerates deterministic Ludvig token and layout artifacts.
inputs:
  - ludvig-contract or token-contract
  - canonical ludvig/ blobs or design/theme.*.ludvig.json
outputs:
  - regenerated token/layout blobs
  - token parity report
verification: Byte-stable output; ludvig-token-audit and bun run test pass.
---

# Skill: Ludvig Generation

## Goal
Regenerate Ludvig theme, layout, and runtime token artifacts deterministically from canonical sources.

## Steps
1. Confirm the contract names canonical blobs under `ludvig/` when present, otherwise `design/theme.*.ludvig.json` and `design/registry.ludvig.json`.
2. Preserve blob conventions: `--` keys only, semantic groups `theme.base`/`theme.styling`/`theme.typography`, nested `gradient`/`pattern`/`opacity` objects, empty string for inherit.
3. Emit keys in a fixed sorted order; LF endings and trailing newline; no generated comments, timestamps, or machine-specific paths.
4. Regenerate runtime copies `src/assets/design/theme.wash.json`, `theme.deep.json`, `theme.roses.json` and `registry.json` from the same source; do not edit them by hand.
5. Keep spring-padding and motion values aligned with spine `policy.motion.springPadding` (8px → 13px, 460ms, reduced-motion respected).
6. Run `ludvig-token-audit`; verify contrast thresholds, low-saturation palette, and cross-theme key parity.
7. Regenerate twice, compare bytes, run `bun run test` and `bun run validate`, then hand the diff to `ludvig-designer`.

## Checks
- Output byte-identical across runs; no orphan token or missing cross-theme key.
- `walkTokens` from `src/lib/design.ts` discovers every emitted `--` key.
- No hardcoded color added to renderer files; theme variants remain harmonious.
