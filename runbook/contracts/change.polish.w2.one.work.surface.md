---
name: change.polish.w2.one.work.surface
description: Wave 2 "One work surface" — fill the page with the work (items 3, 9, 19) via .page sizing and flex fill in App.css, Code.tsx, Canvas.tsx.
---

# Contract: Change — Polish Wave 2, One Work Surface

## Shape
```json
{
  "id": "change.polish.w2.one.work.surface.1",
  "title": "Make the work fill the page: .page min-height sizing, code/canvas/notes/agent flex fill, Extensions card ends with the window",
  "source": "feature.polish.window.finished",
  "status": "approved",
  "owner": "orchestrator",
  "files": [
    "src/App.css",
    "src/modules/Code.tsx",
    "src/modules/Canvas.tsx",
    "src/modules/Code.test.tsx",
    "src/modules/Canvas.test.tsx",
    "src/PageViews.w2.test.tsx"
  ],
  "skills": ["deterministic-tests", "definition-of-success", "coverage-matrix"],
  "contracts": ["change-contract", "definition-of-success-contract", "test-contract"],
  "tests": [
    "test.polish.w2.pageSizing.css",
    "test.polish.w2.codeFill.dom",
    "test.polish.w2.canvasFill.dom",
    "test.polish.w2.extensionsFill.dom",
    "test.polish.w2.noNewFeatures.dom"
  ],
  "success": {
    "assertions": [
      "Item 3: .page is min-height: 100% inside the #pageViewport scroller",
      "Item 3: code, canvas, notes, agent render as height: 100% flex children of their .page",
      "Item 3: the editor textarea area and the canvas pane take the leftover space",
      "Item 9: the Extensions card stops at the window edge; the window below it is empty",
      "Item 9: the Extensions entries list scrolls using the page height delivered by item 3",
      "Item 19: the editor and the canvas pane are the page — no new editor features shipped",
      "The .page-web (browser iframe) page layout is unchanged from main @ d4b4988"
    ],
    "evidence": [
      "bun run test",
      "bun x vitest run",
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

## Fields
| Field | Required/Optional | Type | Rule |
|---|---|---|---|
| `id` | Required | string | `change.polish.w2.one.work.surface.1`. NOTE: the hyphens deviate from the change-contract regex `^change\.[a-z0-9]+(\.[a-z0-9]+)+$`; the dotted alias `change.polish.w2.one.work.surface.1` is accepted wherever a validator enforces the regex. |
| `title` | Required | string | What changes and why, in plain language. |
| `source` | Required | string | `feature.polish.one.work.surface`. **No feature contract with this id exists yet**; until one is authored, the effective source is GitHub issue #1 (LuxDevNet/topos) polish items 3, 9, 19 (issues #4, #10, #20) as scoped in the polish-teams context doc. |
| `status` | Required | string | `draft`. Becomes `approved` before any file in `files` is edited. |
| `owner` | Required | string | `orchestrator` (implementation may be delegated to a single frontend implementing agent; verification is `release-critic`). |
| `files` | Required | array of string | Exact files in scope. `src/modules/Canvas.test.tsx` and `src/PageViews.w2.test.tsx` are **newly created**; the others exist on main @ d4b4988. Out-of-scope edits fail verification. |
| `skills` | Optional | array of string | Resolve in `runbook/registry.json`. |
| `contracts` | Required | array of string | Resolve in `runbook/registry.json`. |
| `tests` | Required | array of string | Unique dotted test ids; each is defined in this body. |
| `success` | Required | object | Assertions from the done-when items 3, 9, 19 plus evidence commands. |

## Current architecture on main @ d4b4988 (assumptions stated explicitly)

These facts are the baseline this contract works against. Wave 4 has **not** landed.

- **Single scroller.** The app renders `#pageViewport` (`src/App.tsx:2015`) as `.page-viewport`
  (`src/App.css:151`): `flex:1; min-height:0; overflow:auto`. It is the only page-level scroll
  container; nothing else in the shell scrolls the page content.
- **`> div` height rule.** `src/App.css:152` declares `.page-viewport > div { height:100%; min-height:100% }`.
  `renderPage()` (`src/App.tsx:1603-1720`) returns the `.page` div directly as the viewport's child,
  so `.page` is the element matched by this rule. When the summary panel is open,
  `.page-viewport.with-summary > div` (`src/App.css:1102`) adds right padding to the same element.
- **`.page` base.** `src/App.css:153`: `height:100%; min-height:100%; padding:18px 22px 24px;
  animation: pageIn 420ms var(--spring-ease) both`. Today `min-height` already wins when content is
  taller than the viewport, so `.page` already behaves as "min-height inside a scroller" for
  content pages; the gap is the **fill** on work surfaces, not the scroller.
- **Variants.** `.page-web` (`src/App.css:154`, external browser iframe page: `padding:0;
  min-height:100%; display:flex; flex-direction:column`), `.page-home` (`:155`, New Tab),
  `.page-ide` (`:629`, Code: `padding:0; height:100%; display:flex; flex-direction:column`),
  `.page-agent` (`:739`, Agent: same). Canvas (`App.tsx:1672`) and Notes (`App.tsx:1670`) use the
  **plain** `.page` — no `display:flex` — so their children rely on `height:100%` resolving against
  the definite height inherited through `.page-viewport > div`.
- **Work roots.** `.module` (`src/App.css:345`): flex column, `height:100%; min-height:0`. The Canvas
  root is `div.module.canvas-module` (`src/modules/Canvas.tsx:624`); the Code root is `.ide` inside
  `.page.page-ide` with `.ide-main > .ide-editor-area > (.ide-gutter/.ide-cm-host + textarea.ide-mirror
  + .ide-minimap)` (`src/modules/Code.tsx:329-405`).
- **Page tools host.** Code's `PageTools` renders into `#pageToolsHost` (`src/App.tsx:1992`,
  `.page-tools`), which sits **outside** `.page-viewport`. Sizing rules must not assume tools are
  inside `.page`, and must not change the tools bar height.
- **PageHead.** Exported from `src/PageViews.tsx:19` but **not mounted** by `renderPage()` on
  main @ d4b4988; no work page renders `.page-head` today. `.page` sizing therefore must not
  depend on Wave 4's PageHead removal, and must not depend on Wave 4's bookmark-bar hiding.
- **Phone frame.** `.app-frame.phone .page { padding:12px }` (`src/App.css:1263`) must keep working.
- **Extensions page.** `ExtensionsView` (`src/PageViews.tsx:259`) renders `.extensions` with
  `.ext-head`, `.ext-tabs`, `.ext-toolbar`, and the entries list in `.ext-groups` (table view wraps
  in `.ext-table-wrap`, `:418`). The page surface is `<div className="page"><ExtensionsView …/></div>`
  (`src/App.tsx:1707-1712`).

## How `height: 100%` flex children are achieved without breaking the browser iframe page

1. `.page` keeps behaving as a scroller child via `min-height:100%` (content pages may grow beyond
   the viewport and scroll in `#pageViewport`). No `overflow` is added at `.page` level — that would
   create a second scrollbar next to `#pageViewport`.
2. Work surfaces get an unbroken definite-height flex chain:
   `.page-viewport > .page (height:100%, from :152) → work root (height:100%, flex column, min-height:0)
   → fill pane (flex:1, min-height:0)`. For code and agent this chain already exists via
   `.page-ide`/`.page-agent`; the change extends the same pattern to canvas and notes (CSS-only:
   make the canvas/notes work root and its body flex-fill), and adds `flex:1; min-height:0` to the
   inner fill panes — the CodeMirror editor area with `textarea.ide-mirror`, and the canvas pane
   (`.canvas-body` / `.canvas` region) — so the textarea and the canvas pane take the leftover space.
3. **The web page is untouchable.** No new or edited rule may select `.page-web` or
   `.page-web .module.browser-native`, and no fixed pixel height may be introduced on them. The
   iframe page keeps `padding:0; min-height:100%; flex column` with the browser module at
   `height:100%` exactly as on main. `test.polish.w2.pageSizing.css` asserts this by reading the
   stylesheet source, and `bun x vite build` output is not relied on for layout truth.
4. `pageIn` (Wave 7 will replace it) is left as-is this wave; the fill must not depend on
   animation timing.
5. Wave 4 will later remove PageHead chrome and hide the bookmark bar on work views. This wave's
   fill must remain correct after those removals (no rule may compensate for chrome that Wave 4
   deletes), and Wave 4 must not need to re-edit the fill selectors declared here.

## Item-by-item scope

- **Item 3 (issue #4) — the fill.** Edit `src/App.css` (`.page` sizing stays; add work-fill rules)
  and add fill classes in `src/modules/Code.tsx` and `src/modules/Canvas.tsx` **only as className or
  wrapper adjustments** — no behavior, state, keymap, or feature changes in either module.
- **Item 9 (issue #10) — Extensions card ends with the window.** The card stops at the window edge
  and the window below it is empty; the entries list scrolls using the page height from item 3.
  The fix is **CSS-only in `src/App.css`** (flex-fill `.extensions`, internal overflow on the
  entries container). If a DOM change inside `ExtensionsView` (`src/PageViews.tsx`) proves
  necessary, it is **out of this contract's file scope** and requires a separate contract
  `change.polish.w2.extensions-view.1` — do not edit `src/PageViews.tsx` under this id.
- **Item 19 (issue #20) — editor and canvas pane are the page.** Delivered by items 3 and 5; item 5
  is Wave 4. Wave 2 ships the fill with **no new editor features**: no new controls, panels,
  keybindings, or status fields in Code or Canvas.

## Ownership split statement

All files in `files` are `src/` frontend files and belong to one implementing agent under this
single contract; no split into separate `change.polish.w2.*` contracts is required. The only
contingent split is the ExtensionsView DOM change above (`change.polish.w2.extensions-view.1`),
which is explicitly excluded from this contract.

## Invariants
- No file in `files` is modified while this contract is `draft`.
- Every behavior change ships one or more of the `tests` below; tests are deterministic
  (jsdom + file reads only — no network, clock, random value, or ordering dependence; no computed
  pixel-layout assertions).
- Sources of truth (`spine/`, `ludvig/`, `design/`, `src/assets/design/`) are not touched; no new
  colors, fonts, shadows, or motion durations — only existing tokens in `theme.*.json` /
  `type.ludvig.json`.
- Emitted files (`engine/oujiji/out/*`, `spine/`, `ludvig/`, `docs/issues.md`, `docs/todo.md`,
  `docs/changelog.csv`, `runbook/registry.json`) are never hand-edited; if derived artifacts drift,
  run `bun run oujiji` and `bun run oujiji:emit -- --write --change change.derived.artifacts.1`.
- `src/modules/Code.tsx` and `src/modules/Canvas.tsx` changes are limited to layout structure
  (classNames/wrappers); any functional diff fails verification (asserted by
  `test.polish.w2.noNewFeatures.dom`).
- Verification is performed by `release-critic`, never by the author alone.
- Wave merge order is T1 → T2 → …; this wave must merge without depending on Wave 4 changes.

## Tests (all deterministic)

| Test id | File | Asserts (deterministically) |
|---|---|---|
| `test.polish.w2.pageSizing.css` | `src/modules/Code.test.tsx` (extend) | Reading `src/App.css` source: `.page` declares `min-height:100%`; `.page-web` still declares `padding:0` and `min-height:100%` with `display:flex; flex-direction:column`; no rule sets a fixed pixel `height` on `.page-web`; fill rules exist for the code editor area and the canvas body. Pure file text assertions — no DOM. |
| `test.polish.w2.codeFill.dom` | `src/modules/Code.test.tsx` (extend) | Rendering `Code` with an open tab: the editor area is the `flex` fill child of `.ide-main`, and `textarea.ide-mirror` lives inside it. Class/structure assertions only. |
| `test.polish.w2.canvasFill.dom` | `src/modules/Canvas.test.tsx` (**new**) | Rendering `Canvas`: root is `.module.canvas-module`, `.canvas-body` and the `.canvas` pane exist with the fill classes from item 3. Class/structure assertions only. |
| `test.polish.w2.extensionsFill.dom` | `src/PageViews.w2.test.tsx` (**new**) | Rendering `ExtensionsView` inside a `.page`: the entries container exists with the fill class from item 9. Class/structure assertions only; `src/PageViews.tsx` itself is not edited. |
| `test.polish.w2.noNewFeatures.dom` | `src/modules/Canvas.test.tsx` (**new**) | The set of Code toolbar button labels and Canvas control button labels equals the fixed list captured on main @ d4b4988 (asserted against an explicit array in the test, no snapshot drift). Guards item 19's "no new editor features". |

## Validation rules
- `id` uses the instructed value `change.polish.w2.one.work.surface.1`; validators that enforce the
  change-contract id regex accept the dotted alias `change.polish.w2.one.work.surface.1` as the
  canonical form. No timestamp in the id or body.
- Every path in `files` exists on main @ d4b4988 or is marked newly created above
  (`src/modules/Canvas.test.tsx`, `src/PageViews.w2.test.tsx`).
- Every `skills`/`contracts` value resolves in `runbook/registry.json`.
- `source` (`feature.polish.one.work.surface`) does not resolve yet: authoring
  `feature.polish.one.work.surface` is a precondition for `status: approved`, and this contract
  must be updated to reference it before implementation.
- `verified` requires a release-critic verdict with verbatim command output from `success.evidence`.
- On Windows, use the `bun x` gate variants from the environment notes (`bun x tsc --noEmit`,
  `bun x tsc --noEmit -p tsconfig.engine.json`, `bun x vitest run`, `bun x vite build`); Rust gates
  are not required (no `src-tauri/` files in scope).
