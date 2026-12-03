---
name: change.polish.w7.motion.once
description: Wave 7 "Motion, once" — one spring padding transition on view open, registry appliesTo truth, pageIn/breathe cleanup, and one shared row transform.
---

# Contract: Change — Wave 7 Motion, once

## Shape

```json
{
  "id": "change.polish.w7.motion.once.1",
  "title": "Motion, once: spring padding is the only view-open motion; registry appliesTo matches reality; pageIn opacity-0 and the New Tab breathe loop removed; one shared 200ms row transform",
  "source": "feature.polish.window.finished",
  "status": "approved",
  "owner": "orchestrator",
  "files": [
    "src/App.css",
    "design/registry.ludvig.json",
    "src/assets/design/registry.json",
    "src/lib/motion.test.ts"
  ],
  "skills": [
    "contract-first-feature",
    "deterministic-tests",
    "ludvig-token-audit",
    "ludvig-generation",
    "spine-validation"
  ],
  "contracts": [
    "change-contract",
    "ludvig-contract",
    "definition-of-success-contract",
    "test-contract"
  ],
  "tests": [
    "test.motion.w7.spring-padding.once",
    "test.motion.w7.appliesTo.matches.transitions",
    "test.motion.w7.pageIn.no-opacity-from-zero",
    "test.motion.w7.breathe.newtab.not-infinite",
    "test.motion.w7.row.transform.shared",
    "test.motion.w7.row.stagger.four",
    "test.motion.w7.reduced-motion.cut.kept"
  ],
  "success": {
    "assertions": [
      "Opening a view runs exactly one padding transition, between --spring-pad-rest (8px) and --spring-pad-open (13px), on --spring-duration (460ms) and --spring-ease; page content is visible on the first frame (no opacity 0 start)",
      "policy.motion.springPadding.appliesTo in the design registry is the exact set of CSS selectors that transition --spring-pad-rest to --spring-pad-open, verified bidirectionally against src/App.css",
      "@keyframes pageIn no longer animates opacity from 0; the view-open motion is the spring padding transition from item 1",
      "The New Tab dot (.nt-brand i) no longer runs an infinite breathe animation",
      "Search hit rows, note rows, and palette rows share exactly one transform effect on --spring-ease, at most 200ms, with no opacity from 0 and a static stagger covering at most the first four rows",
      "The prefers-reduced-motion cut is unchanged: transitions ~0ms and animations disabled, including the new row transform and stagger",
      "No new motion duration, easing, color, font, or shadow token is introduced"
    ],
    "evidence": [
      "bun x vitest run src/lib/motion.test.ts",
      "bun x vitest run",
      "bun run test",
      "bun run validate",
      "bun x tsc --noEmit",
      "bun x tsc --noEmit -p tsconfig.engine.json",
      "bun x vite build",
      "bun run oujiji",
      "bun run emit:check"
    ]
  }
}
```

## Scope

Polish items 1, 2, 26, 32 (issues #2, #3, #27, #33). Base for all assumptions: `main @ d4b4988`.

| Item | Requirement |
|---|---|
| 1 | Opening a view runs one padding transition on `--spring-duration` / `--spring-ease`; content visible on the first frame. Rest 8px, open 13px via `--spring-pad-rest` → `--spring-pad-open`. |
| 2 | `appliesTo` in `policy.motion` matches the selectors that actually transition `--spring-pad-rest` → `--spring-pad-open`. |
| 26 | `pageIn` opacity 0 replaced by the spring padding from item 1; the infinite `breathe` on the New Tab dot stops; `prefers-reduced-motion` keeps the current cut (`.01ms` transitions, no animations). |
| 32 | Search hits, note rows, palette rows share one transform on `--spring-ease`, at most 200ms, no opacity from 0, stagger of four rows; reduced motion turns it off. |

## Current state (against main @ d4b4988)

- `src/App.css:153,156` — `.page` runs `pageIn 420ms` and `@keyframes pageIn` starts `from{opacity:0;transform:translateY(10px) scale(.994)}`; `pageIn` is also reused by `.pal`, `.ctx-menu`, `.approve-card`, `.profile-menu`.
- `src/App.css:165,166` — `.nt-brand i` runs `breathe 3.2s ... infinite`; `.agent-thinking i` (line 773) also runs `breathe 1.5s ... infinite` but is **not** in this contract's scope (see Decisions).
- Pad-token transition pairs today: `.omnibox` (127/129), `.tree-item` (108/109), `.bb-peek` (229/230), `.nt-omni` (167/168).
- `policy.motion.springPadding` (`design/registry.ludvig.json` ≡ `src/assets/design/registry.json`, kept byte-equivalent by `test.design.registry-sync`): `restPx: 8`, `expandedPx: 13`, `durationMs: 460`, `easing: "spring"`, `appliesTo` is descriptive prose (`"omnibox"`, `"bottombar"`, `"sidebar tree items"`, `"bookmark chips"`, `"frequent shortcuts"`, `"tabs"`, `"page transitions"`) — not selector names.
- Existing tokens are reused only; `--spring-duration: 460ms`, `--spring-ease` (spring linear easing), `--spring-pad-rest: 8px`, `--spring-pad-open: 13px`. 200ms already exists in `App.css` (`ctx-menu`/`profile-menu`), so no new duration is needed for item 32.

## Invariants

1. **Registry is a design source of truth.** `design/registry.ludvig.json` is the canonical blob; `src/assets/design/registry.json` is its runtime mirror. The mirror is **never hand-edited**: edit the canonical blob, then regenerate (`bun run oujiji` + `bun run oujiji:emit -- --write --change change.derived.artifacts.1`, `bun run emit:check`), so `test.design.registry-sync` stays green. This portion of the change is executed under `ludvig-contract` by **ludvig-designer** (see Ownership split).
2. **Authoring-side test reads the registry directly.** `src/lib/motion.test.ts` reads `src/assets/design/registry.json` and `src/App.css` from disk (`readFileSync`, following the pattern in `src/lib/design.test.ts`) — not through `design.ts` exports, not through a fixture copy.
3. **No value drift.** `restPx`, `expandedPx`, `durationMs`, `easing`, `signature`, `nonEssential`, `respectsReducedMotion`, and the `token` field are unchanged; only `appliesTo` may change, plus nothing else in `policy.motion`. No new CSS custom property, duration, easing, color, font, or shadow anywhere.
4. **One padding transition on view open.** The view-open motion is a single `padding` transition between the two pad tokens on `--spring-duration` / `--spring-ease`. No opacity or transform participates in the view-open entrance.
5. **Reduced motion keeps the current cut.** The `@media (prefers-reduced-motion: reduce)` block at `src/App.css:341` keeps `transition-duration: .01ms !important; animation: none !important` semantics and must cover every selector added by this change.
6. **Deterministic tests only.** No network, clock, random values, or ordering dependence; the tests parse static files only.
7. **Out of scope.** `.agent-thinking i` breathe, `tabPop`, `spin`, `.summary-pane` slide, and all other transitions not named above. No new pages, tokens, or product surface.

## Ownership split (required by change-contract invariant)

The `files` list mixes two owners, so the change is executed as two work items under this one contract:

- **W7-a (implementer agent, owned by orchestrator):** `src/App.css` items 1, 26, 32 + `src/lib/motion.test.ts`. AppliesTo assertions for item 2 are authored here as the failing-first test.
- **W7-b (ludvig-designer, under `ludvig-contract`):** `design/registry.ludvig.json` `policy.motion.springPadding.appliesTo` rewrite + regeneration of `src/assets/design/registry.json` per Invariant 1. Run `ludvig-token-audit` and `spine-validation` before handoff; the spine's `policy.motion.springPadding` (8 → 13px, 460ms) must still align.

Merge order W7-b after W7-a's test exists so the registry edit lands against a verified bidirectional test. `release-critic` verifies both; never the author alone.

## Test contract (`src/lib/motion.test.ts`, newly created)

All tests parse `src/App.css` and `src/assets/design/registry.json` from disk via `readFileSync`. Vitest ids must appear verbatim as `it("...")` descriptions.

| Test id | Assertion |
|---|---|
| `test.motion.w7.spring-padding.once` | The view-open rule (`.page` or its declared replacement) transitions `padding` exactly once using `--spring-duration` and `--spring-ease`; the rest state uses `--spring-pad-rest` and the opened state uses `--spring-pad-open`; the registry's `restPx`/`expandedPx` remain 8/13. No `opacity` or `transform` in the view-open entrance animation. |
| `test.motion.w7.appliesTo.matches.transitions` | Extracts every selector in `App.css` whose rule transitions a `padding*` property using `--spring-pad-rest` (or `--spring-pad-open`) together with `--spring-ease`; asserts it equals `policy.motion.springPadding.appliesTo` set-wise, and every `appliesTo` entry is a literal CSS selector that exists in `App.css`. (Requires W7-b to store selector strings, e.g. `.omnibox`, `.tree-item`, `.bb-peek`, `.nt-omni`, and the view-open selector from item 1.) |
| `test.motion.w7.pageIn.no-opacity-from-zero` | `@keyframes pageIn` either no longer exists or its `from` frame does not set `opacity: 0` (or any opacity < 1); no rule applies an entrance animation to `.page`. |
| `test.motion.w7.breathe.newtab.not-infinite` | The `.nt-brand i` rule does not reference `animation` with `breathe` and `infinite` (the rule may keep a static ring); the `@keyframes breathe` loop is not applied to the New Tab dot. |
| `test.motion.w7.row.transform.shared` | `.result-card`, `.note-item`, and `.pitem` rows share exactly one transform effect: identical timing function `--spring-ease`, duration ≤ 200ms, transform-only (no `opacity` from 0 in the row entrance). |
| `test.motion.w7.row.stagger.four` | The stagger is expressed as static CSS (e.g. `nth-child` delays), covers at most the first four rows (rows 5+ get no delay), and every delay value is a fixed literal (no `calc` on time-dependent runtime values, no animation delay depending on row count). |
| `test.motion.w7.reduced-motion.cut.kept` | The `@media (prefers-reduced-motion: reduce)` block still forces `transition-duration` ≈ 0 and disables animations with `!important`, and its selector list still applies globally (`*, *::before, *::after`) so the new row transform and view-open padding transition are cut under reduced motion. |

## Definition of success

- Every `success.assertions` item demonstrated by the named test or by direct evidence.
- Gate evidence (Windows/WDAC environment — use `bun x` for tsc/vitest/vite):
  1. `bun x vitest run src/lib/motion.test.ts` (new tests green twice in a row — no flake)
  2. `bun x vitest run` (full suite green, incl. `test.design.registry-sync` and `test.spine.ids.resolve`)
  3. `bun run test`, `bun run validate`
  4. `bun x tsc --noEmit`, `bun x tsc --noEmit -p tsconfig.engine.json`
  5. `bun x vite build`
  6. `bun run oujiji`, `bun run emit:check` (registry mirror regenerated, no drift)
  7. No Rust is touched, so no `cargo` gate; no hand-edited emitted file (`runbook/registry.json`, `spine/`, `ludvig/`, `docs/issues.md`, `docs/todo.md`, `docs/changelog.csv`, `engine/oujiji/out/*`).

## Decisions recorded

- **D1 — `.agent-thinking i` keeps its breathe loop.** Item 26 names only the New Tab dot. The agent "thinking" indicator is a process-state signal, not decoration; removing it belongs to a different item. Flagged to `release-critic` so the exclusion is explicit, not accidental.
- **D2 — `appliesTo` becomes literal selector strings.** The current prose labels cannot be checked bidirectionally. Rewriting entries as exact CSS selectors is the minimal format change that satisfies item 2 deterministically; it is a `ludvig-contract` field-format change owned by ludvig-designer, with values otherwise untouched.
- **D3 — pageIn reuse.** `pageIn` is shared by `.pal`, `.ctx-menu`, `.approve-card`, `.profile-menu` overlays. Only the view-open usage (`.page`) is replaced by the spring padding; overlays may keep a non-opacity-0 form of `pageIn` or an equivalent, per `test.motion.w7.pageIn.no-opacity-from-zero`. No overlay may start invisible (`opacity: 0`).
- **D4 — `.page` hardcoded padding (18px 22px 24px) is not the subject of item 1.** Item 1 governs the open-state motion only; Wave 2 (item 3) owns `.page` sizing. This contract assumes `.page` structure as of `d4b4988` and must be re-validated against the merge queue (T1–T6 merge before T7).

## Handoff

ludvig-designer (W7-b) → spine-guardian (spine `policy.motion` alignment) → test-engineer (deterministic test review) → release-critic (verdict with verbatim command output).
