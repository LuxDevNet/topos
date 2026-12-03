---
name: ludvig-token-audit
description: Audits Ludvig token blobs and CSS custom properties for safe, harmonious changes.
inputs:
  - token-contract or ludvig-contract
  - design/theme.*.ludvig.json and src/assets/design/theme.*.json
  - src/lib/design.ts, src/lib/designCustom.ts
outputs:
  - token audit report
  - required corrections
verification: bun run test and bun run validate pass; contrast >= 4.5 and token parity confirmed.
---

# Skill: Ludvig Token Audit

## Goal
Verify that every Ludvig token change is harmonious across themes, accessible, and compatible with the renderer's token walkers and customization knobs.

## Steps
1. Enumerate all `--` keys from `theme.base`, `theme.styling`, `theme.typography` in each `design/theme.*.ludvig.json` via the same recursion as `walkTokens`.
2. Compare key sets across wash/deep/roses; differences must be declared in the contract and meaningful (e.g. a theme-specific accent), never accidental.
3. Confirm empty string values mean inherit and that nested `gradient`/`pattern`/`opacity` objects remain objects, not flattened strings.
4. Check palette rules from `docs/DESIGN.md`: deeper washed teal, low saturation, no neon; `--function` shifts across wash → deep → roses; `codexTheme` mirrors palette.
5. Check accessibility targets: body contrast ≥ 4.5 (AAA ≥ 7), 2px focus ring, 28px targets, reduced motion honored, no color-only signals.
6. Verify `applyDesign()` remains idempotent: base theme applied first, saturation clamped 0–1.5, opacity 0.35–1, scale 0.8–1.5, explicit `tokens` overrides last.
7. Scan `src/modules/` and `src/*.tsx` for hardcoded hex/rgb colors; report any as a violation unless the contract approves it.
8. Confirm runtime copies in `src/assets/design/` match canonical blobs and that `policy.motion.springPadding` in the spine agrees with docs/DESIGN.md §5.

## Checks
- All token keys start with `--`; no missing cross-theme key; no orphan key in renderer.
- Contrast assertions have deterministic test evidence.
- No theme contains a timestamp, generated comment, or host-specific path.
