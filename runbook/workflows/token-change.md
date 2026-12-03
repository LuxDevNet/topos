---
name: token-change
description: Harmonious Ludvig token or theme change.
trigger: Theme palette, CSS custom property, layout slot, font, or motion token change request.
agents:
  - orchestrator
  - ludvig-designer
  - spine-guardian
  - test-engineer
  - docs-scribe
  - release-critic
skills:
  - ludvig-token-audit
  - ludvig-generation
  - spine-validation
  - performance-budget
  - deterministic-tests
inputs:
  - token-contract or ludvig-contract
  - design/theme.*.ludvig.json, src/lib/designCustom.ts
outputs:
  - harmonious token blobs
  - audit and parity report
  - synchronized docs/DESIGN.md notes
verification: Contrast, parity, and determinism checks pass
---

# Workflow: Token Change

## Stages
1. **Scope** — `orchestrator` opens a `token-contract` naming every affected token and theme variant. Gate G1.
2. **Audit** — `ludvig-designer` runs `ludvig-token-audit` on current blobs, `walkTokens`, and hardcoded-color scan. Gate G2.
3. **Change** — update canonical blobs harmoniously across wash/deep/roses; keep `--` keys, inherit semantics, and idempotent `applyDesign()`. Gate G3.
4. **Regenerate** — `ludvig-generation` updates `src/assets/design/theme.*.json`; `spine-guardian` verifies `themeVariants` and motion tokens still align. Gate G4.
5. **Verify** — `test-engineer` adds deterministic token/clamping/contrast tests; `docs-scribe` updates docs/DESIGN.md palette notes; run `bun run test` and `bun run validate`. Gate G5.
6. **Release** — `release-critic` re-checks parity, contrast, reduced motion, and no hardcoded colors. Gate G6.

## Gates
| Gate | Condition | Owner | On failure |
|---|---|---|---|
| G1 | Contract names tokens, variants, and source | orchestrator | No edit |
| G2 | Baseline audit recorded | ludvig-designer | Fix audit blockers first |
| G3 | All variants harmonious; no orphan key | ludvig-designer | Rework token set |
| G4 | Mirrors and spine references consistent | spine-guardian | Regenerate again |
| G5 | Token tests deterministic and green | test-engineer | Rewrite tests |
| G6 | Independent verdict pass | release-critic | Return to ludvig-designer |

## Rollback
Restore all token blobs and mirrors from the contract's file list together; partial rollback leaves themes inconsistent. Restore the prior `topos.design` schema behavior only if `designCustom.ts` changed, keeping `schema: 2` migrations intact.

## Success criteria
- Cross-theme key parity holds; contrast ≥ 4.5 (AAA ≥ 7 where claimed); low-saturation no-neon palette preserved.
- `walkTokens` discovers every key; no hardcoded color in `src/modules/` or `src/*.tsx`.
- `bun run test`, `bun run validate`, and token audit pass.
