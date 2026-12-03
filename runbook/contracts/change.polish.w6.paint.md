---
name: change-contract
description: Wave 6 "Paint" — font unblock, work-card shadow, no image/favicon requests, chrome blur (items 21, 22, 28, 23; issues #22, #24, #29, #23).
---

# Contract: change.polish.w6.paint.1

## Shape
```json
{
  "id": "change.polish.w6.paint.1",
  "title": "Wave 6 Paint: no font request before paint, one work-card shadow, no internal image/favicon requests, one chrome blur with a high-contrast opaque fallback",
  "source": "feature.polish.window.finished",
  "status": "approved",
  "owner": "orchestrator",
  "files": [
    "index.html",
    "src/App.css",
    "src/lib/designCustom.ts",
    "src/polish.w6.paint.test.ts",
    "src/App.css.w6.test.ts"
  ],
  "skills": ["contract-first-feature", "deterministic-tests"],
  "contracts": ["change-contract", "test-contract", "definition-of-success-contract", "token-contract"],
  "tests": [
    "test.polish.w6.font.no.request.before.paint",
    "test.polish.w6.font.system.preset.first",
    "test.polish.w6.font.preset.fetches.own.family",
    "test.polish.w6.work.card.single.shadow",
    "test.polish.w6.flat.borders.panel.page.notes.code",
    "test.polish.w6.no.img.or.favicon.request",
    "test.polish.w6.chrome.single.blur",
    "test.polish.w6.high.contrast.removes.blur.bars.opaque"
  ],
  "success": {
    "assertions": [
      "21: index.html contains no stylesheet, preconnect, or preload to fonts.googleapis.com / fonts.gstatic.com before paint; the six families (Schibsted Grotesk, Bricolage Grotesque, Instrument Sans, Inter, Cascadia Code, JetBrains Mono) resolve to zero requests on a cold first paint",
      "21: first paint uses the `system` preset from type.ludvig.json (system-ui / -apple-system / Segoe UI / ui-monospace / Consolas) — no webfont fetch occurs until the user picks a preset",
      "21: choosing a preset fetches only that preset's own families; the other five families are never requested",
      "22: .panel, .page, .notes surfaces, and .code-editor render flat 1px borders (no box-shadow); exactly one work card carries box-shadow: var(--shadow-search); no new shadow or color token is introduced",
      "28: src/ contains no `<img>` element and no favicon request path for internal marks; internal marks remain inline icons and faviconGlyph (registry.json a11y.faviconGlyph); external pages keep their own images",
      "28: index.html no longer requests /topos.svg as rel=icon; the window/tray icon stays the bundled icon in src-tauri/tauri.conf.json",
      "23 (LAST): title bar, bookmark bar, and bottom bar share ONE backdrop blur over the existing --menu fill; the work surface (.page content, editor, canvas pane) stays sharp; no second blur is added to the work surface",
      "23: the high-contrast path removes the blur and renders the bars opaque whenever bar text contrast would fall below the registry's declared level (registry.json a11y.bodyContrastMinimum: 4.5, WCAG 2.2 AA target)"
    ],
    "evidence": [
      "bun x tsc --noEmit",
      "bun x tsc --noEmit -p tsconfig.engine.json",
      "bun x vitest run (bun run test equivalent under Windows WDAC)",
      "bun x vite build",
      "bun run validate",
      "bun run oujiji",
      "bun run emit:check"
    ]
  }
}
```

## Item mapping (issue = item + 1)
| Item | Issue | Surface | Step order |
|---|---|---|---|
| 21 | #22 | index.html, src/lib/designCustom.ts | Step 1 (font unblock) |
| 22 | #24 | src/App.css | Step 2 (work-card shadow) |
| 28 | #29 | index.html, src/ guard test | Step 3 (no images) |
| 23 | #23 | src/App.css | Step 4 (chrome blur) — deliberately LAST |

## Step order (binding)
1. **Font unblock (item 21).** Remove the Google Fonts stylesheet link and both preconnects from index.html. First paint resolves fonts from the `system` preset declared in type.ludvig.json (`system-ui, -apple-system, "Segoe UI", sans-serif` / `ui-monospace, Consolas, monospace`). Font strings in theme blobs are not edited; a non-system preset chosen at runtime fetches only its own families (lazy `@font-face`/link injection from src/lib/designCustom.ts). No caching layer, no font-display tradeoff beyond the removal.
2. **Work-card shadow (item 22).** In src/App.css: `.panel`, `.page`, notes surfaces, and `.code-editor` keep flat 1px borders (`1px solid var(--border-color)` / `var(--border-subtle)`) with no box-shadow. The single work card gets `box-shadow: var(--shadow-search)` (defined in theme.chrome.json — reference only). No new `--shadow-*` or color tokens; no edits to theme blobs.
3. **No images (item 28).** Remove `<link rel="icon" href="/topos.svg" />` from index.html (the favicon fetch). The window and tray icon continue to come from the bundled icons in src-tauri/tauri.conf.json; the app chrome keeps rendering marks as inline icons and `faviconGlyph`. External pages loaded in webviews keep their own images — untouched. Ship the guard test so regressions fail.
4. **Chrome blur (item 23) — LAST.** Title bar (`.titlebar`), bookmark bar (`.bookmarks-bar`), and bottom bar (`.bottombar`) get one shared backdrop blur treatment over the existing `--menu` fill. The work surface stays sharp: no backdrop-filter may be added to `.page`, editor, canvas pane, or their children. The existing `backdrop-filter` rules on `.bottombar` and overlay panes (findbar, summary-pane, canvas toolbars) are NOT this item's surface except `.bottombar`, which is normalized to the single chrome blur. High-contrast requirement: when `--contrast: high` (theme.hc.json / contrast toggle) or whenever the computed bar text contrast would drop below the registry's declared `bodyContrastMinimum: 4.5`, the blur is removed and the bars render opaque (`--menu` solid, theme.hc.json `--menu: #000` satisfies this naturally). Deterministic, CSS-driven — no runtime measurement.

## Test plan (Vitest, deterministic — file/static analysis + CSS parsing, no network, no browser, no clock)
- `test.polish.w6.font.no.request.before.paint` — reads index.html; asserts no `fonts.googleapis.com` / `fonts.gstatic.com` reference, no `rel="stylesheet"` font link, no `<link rel="preload">` of font assets.
- `test.polish.w6.font.system.preset.first` — reads type.ludvig.json; asserts the `system` preset's font tokens require no webfont (values contain only system stacks); asserts the default/initial preset selection in src/lib/designCustom.ts resolves to `system`.
- `test.polish.w6.font.preset.fetches.own.family` — pure-function test of the lazy fetch in designCustom.ts: given each non-system preset, the set of requested families equals exactly that preset's own families; given `system`, the requested set is empty. No network: the fetch surface is injected/mocked.
- `test.polish.w6.work.card.single.shadow` — parses src/App.css; asserts `.panel`, `.page`, `.notes*`, `.code-editor` declarations contain no `box-shadow`; asserts exactly one selector carries `box-shadow: var(--shadow-search)` on the work card; asserts no new `--shadow-` or color custom-property definitions were added to App.css.
- `test.polish.w6.no.img.or.favicon.request` — walks src/**/*.{ts,tsx,css}; asserts zero `<img` occurrences and zero `favicon`/`topos.svg` request paths; asserts index.html has no `rel="icon"` link; asserts registry.json `faviconGlyph` is the only favicon mark.
- `test.polish.w6.chrome.single.blur` — parses src/App.css; asserts the `.titlebar`/`.bookmarks-bar`/`.bottombar` chrome group uses exactly one backdrop-filter declaration (single blur over `--menu`); asserts no backdrop-filter inside work-surface selectors (`.page`, `.code*`, `.canvas` pane excluding its existing floating toolbars outside item 23's scope).
- `test.polish.w6.high.contrast.removes.blur.bars.opaque` — parses src/App.css (and the hc theme path); asserts the high-contrast rule disables backdrop-filter on the chrome bars and sets an opaque `--menu` background; asserts the rule keys off the existing contrast state, not a new token.

## Assumptions (stated against main @ d4b4988)
- `--shadow-search` is already defined in theme.chrome.json (`0 6px 22px rgba(21,49,47,.05)`); item 22 consumes it and adds no token.
- The `--menu` fill already exists in every theme blob (`theme.*.json` line 17/43); item 23 blurs over it, never redefines it.
- `backdrop-filter` currently exists on `.bottombar` (10px), `.summary-pane`, `.canvas-toolbar`, `.canvas-controls`, `.minimap` — item 23's "one chrome blur" covers the three chrome bars; floating overlay panes are outside this wave's file-level done-when but must not gain a second blur on the work surface.
- `src/lib/designCustom.ts` is the runtime customization hook (ludvig-designer-owned per runbook/agents/ludvig-designer.md); the on-choice family fetch belongs there. index.html and src/App.css are the paint surface executed by the T6 implementer under this contract; tests are authored to the test-contract.
- Removing `rel="icon"` is safe: src-tauri/tauri.conf.json declares bundled window icons and lib.rs uses `default_window_icon()` for the tray — no runtime favicon dependency.
- Waves T5 (type ramp) merges before T6; this contract assumes T5's size ramp is landed in src/App.css or will be reconciled at merge (orch-merge-reconciler) — no size edits here.

## Out of scope (hard)
- No new pages, no new shadow/color/font/motion tokens, no theme blob edits, no registry.json edits, no emitted-file hand edits, no remote favicons or result thumbnails, no new image requests.
- External pages' images and webviews are untouched.
- Item 23 never ships if it forces the work surface to blur; if the single chrome blur cannot hold AA contrast on a theme, that theme's bars ship opaque (blur removed) — that is the done-when, not a fallback.

## Validation
- id matches `^change\.[a-z0-9]+(\.[a-z0-9]+)+$` — `change.polish.w6.paint.1` ✓
- files exist or are marked newly created: `src/polish.w6.paint.test.ts` and `src/App.css.w6.test.ts` are NEW (one CSS-parsing suite may be merged into the other at implementation; if merged, keep `src/polish.w6.paint.test.ts` and drop the second path via a status update, never silent drift).
- Verification is performed by `release-critic`, never the author; `verified` requires verbatim command output including the `bun x` evidence set above.
