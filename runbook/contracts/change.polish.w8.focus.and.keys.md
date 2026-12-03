---
name: change-polish-w8-focus.and.keys
description: Wave 8 "Focus and keys" — focus lands inside the opened tool, Ctrl+T/Ctrl+W/Ctrl+Enter keys work and match the registry, find scrolls the first hit, the star drives the on-screen bookmark bar, and one focus ring remains.
---

# Change Contract: change.polish.w8.focus.and.keys.1

```json
{
  "id": "change.polish.w8.focus.and.keys.1",
  "title": "Wave 8: focus moves into the opened tool, tab/keys behave (Ctrl+T, Ctrl+W, Ctrl+Enter) and match the registry, find scrolls the first match, the star drives the visible bookmark bar, and one focus ring remains",
  "source": "feature.polish.window.finished",
  "status": "approved",
  "owner": "orchestrator",
  "files": [
    "src/App.tsx",
    "src/assets/design/registry.json",
    "src/App.css",
    "src/keys.test.tsx",
    "src/focus.test.tsx"
  ],
  "skills": [],
  "contracts": ["feature-contract", "test-contract", "definition-of-success-contract", "ludvig-contract"],
  "tests": [
    "test.w8.keys.ctrl-t.new-tab",
    "test.w8.keys.ctrl-w.close-active-tab",
    "test.w8.keys.ctrl-enter.canvas-runs-graph",
    "test.w8.keys.registry.matches-handler",
    "test.w8.find.scroll-first-match-count-stays",
    "test.w8.star.chip-on-visible-bookmark-bar",
    "test.w8.focus.tool-control-focused-viewport-not-focused",
    "test.w8.focus.one-ring-no-extra-halos"
  ],
  "success": {
    "assertions": [
      "Item 4: after applyWorkspace/activateTabId activates a tab or surface (current workspace model; the retired activate() function is not referenced), focus is inside the opened tool's primary control (notes textarea, code textarea, canvas pane control, search input), and document.activeElement is never the #pageViewport wrapper.",
      "Item 11: Ctrl+T opens the new tab surface; Ctrl+W closes the active tab through the existing closeTab/closeTabState path; with the active tab's surface is workspace.canvas, Ctrl+Enter runs the existing canvas graph (not merely opens the surface); every registry commands key resolves to a handler branch.",
      "Item 12: Ctrl+F keeps the existing count behavior and the page scrolls the first match into view; no find index, no navigation UI, no iframe/webview find added beyond the existing webview_find invoke path.",
      "Item 13: toggleStar adds and removes a chip on the bookmark bar already rendered on screen, persisted only through the existing bookmarks state (localStorage via saveBookmarks); no bookmark database, no new storage layer.",
      "Item 29: exactly one focus ring remains (:focus-visible 2px solid var(--function)); the extra box-shadow 0 0 0 1px rings on canvas nodes (.node.selected), theme cards (.theme-card.on) and layout cards (.layout-card[aria-pressed=\"true\"]) are removed; selected-state border-color survives the halo removal.",
      "No timestamps, no new tokens, no new colors/shadows; registry edits are limited to the commands block and go through ludvig-designer ownership.",
      "All gates green: bun x tsc --noEmit, bun x vitest run, bun x vite build, bun run validate, bun run oujiji, bun run emit:check; oujiji:emit --write only if derived artifacts drifted."
    ],
    "evidence": [
      "bun x tsc --noEmit",
      "bun x tsc --noEmit -p tsconfig.engine.json",
      "bun x vitest run",
      "bun x vite build",
      "bun run validate",
      "bun run oujiji",
      "bun run emit:check",
      "bun run oujiji:emit -- --write --change change.derived.artifacts.1 (only if spine/ludvig/docs drifted from the registry.json commands edit)"
    ]
  }
}
```

## Body

### 1. Why

Polish items 4, 11, 12, 13, 29 (issues #5, #12, #13, #14, #30). The shell lies in three ways today (main @ d4b4988):

- **Focus is dropped.** `applyWorkspace` (App.tsx ~L338) commits workspace state, syncs the omnibox and restores scroll, but never moves keyboard focus into the opened tool. `#pageViewport` has `tabIndex={-1}` (App.tsx ~L2015) and the user lands nowhere (or on the body).
- **Keys disagree with the registry.** `src/assets/design/registry.json` `commands` declares `canvas.run` = `Ctrl+Enter`, but the global handler (App.tsx ~L1497–1565) has no Ctrl+Enter branch, and `runCommand("canvas.run")` (App.tsx ~L1418) only *opens* the canvas surface — it does not run the graph. `Ctrl+W` (close active tab) is handled nowhere, and `tab.new`/`tab.close` are absent from the registry `commands` block even though `Ctrl+T` is handled at ~L1564.
- **Two competing ring systems.** `:focus-visible` (App.css L16, 2px `--function`) is the declared ring, but `.node.selected` (L417), `.theme-card.on` (L520) and `.layout-card[aria-pressed="true"]` (L526) stack a second `box-shadow: 0 0 0 1px var(--function)` halo on top of their border.

### 2. Scope, per file and owner

| File | Owner | Change |
|---|---|---|
| `src/App.tsx` | tauri-bridge | Add a `Ctrl+W` branch calling the existing `closeTab(activeTabId)` path; add a `Ctrl+Enter` branch that, when the active tab's surface is `workspace.canvas`, triggers the existing canvas graph run (via the module's existing run affordance, e.g. a ref/event into `src/modules/Canvas.tsx`); extend `applyWorkspace` so the opened tool's primary control receives focus after commit; never focus `#pageViewport` as a target. `src/` is read freely; implementation goes through the owning agent under this contract. |
| `src/assets/design/registry.json` | **ludvig-designer** | `commands` block only: add `tab.new` (`Ctrl+T`, `shell.workspace`) and `tab.close` (`Ctrl+W`, `shell.workspace`); keep every existing entry's label/key/surface; no other section of this source-of-truth blob is touched. This file is a design source of truth — the block is authored and approved by ludvig-designer under this contract; the implementing agent does not hand-edit it. |
| `src/App.css` | **ludvig-designer** | Remove `box-shadow: 0 0 0 1px var(--function)` from `.node.selected`, `.theme-card.on`, and `.layout-card[aria-pressed="true"]`. Keep `border-color: var(--function)` on those selected states, keep `:focus-visible` (L16) untouched, keep `.ws-tab.selected`'s `inset` ring (L1061) out of scope (item 29 names nodes and theme cards). |
| `src/keys.test.tsx` (new) | test-engineer | Deterministic Vitest tests for items 11, 12, 13 (see §3). |
| `src/focus.test.tsx` (new) | test-engineer | Deterministic Vitest tests for items 4, 29 (see §3). |

Mixed ownership note (per change-contract invariant): the registry block and the CSS ring removal are ludvig-designer-authored; App.tsx wiring is tauri-bridge; tests are test-engineer. The contract keeps all five files in one change because the assertions are one behavior set; ownership is enforced per-file at implementation time, and any conflict on these files at merge time is resolved by intent-aware reconciliation (orch-merge-reconciler).

### 3. Tests (all deterministic — jsdom, no network, no clock, no randomness)

`src/keys.test.tsx`:

- `test.w8.keys.ctrl-t.new-tab` — render the App shell, dispatch a `KeyboardEvent("keydown", { ctrlKey: true, key: "t" })` on `window`, assert the tab list gains a new-tab surface tab and it becomes `activeTabId`.
- `test.w8.keys.ctrl-w.close-active-tab` — seed two tabs, activate the second via `activateTabId`/`applyWorkspace`, dispatch `Ctrl+W`, assert the active tab is closed through `closeTabState` semantics and the first tab is active.
- `test.w8.keys.ctrl-enter.canvas-runs-graph` — activate a `workspace.canvas` tab with a deterministic two-node graph seeded through the existing canvas state helpers, dispatch `Ctrl+Enter`, assert the graph's run result appears in the canvas pane (the existing run path in `src/modules/Canvas.tsx`, no new runner).
- `test.w8.keys.registry.matches-handler` — read `src/assets/design/registry.json` (the design source of truth) and, for every entry in `commands`, assert a matching branch exists in the handler (parse or mirror the handler's key table; the parity table lives in the test, not in a new runtime module). Covers `Ctrl+T`, `Ctrl+W`, `Ctrl+Enter` and all existing entries.
- `test.w8.find.scroll-first-match-count-stays` — open find via `Ctrl+F`, type a query against deterministic page content, assert `findCount` equals the highlighted-match count and that `scrollToFindHit` was invoked for index 0 (spy on the imported helper); assert no next/previous index UI is rendered. Regression-guards the existing `src/lib/findInPage` behavior and the external `webview_find` invoke path (asserted absent in jsdom, per `isTauriRuntime()`).
- `test.w8.star.chip-on-visible-bookmark-bar` — render the shell with an empty bookmark state, click the star (`toggleStar`), assert a `.bm-chip` for the current URL appears in the rendered bookmark bar row; click it again, assert the chip is gone. Assert persistence goes through the existing `saveBookmarks`/`loadBookmarks` localStorage path only (`src/lib/bookmarks`).

`src/focus.test.tsx`:

- `test.w8.focus.tool-control-focused-viewport-not-focused` — for each openable work surface (notes, code, canvas, search), activate it through `applyWorkspace`/`openSurface` (never the retired `activate()`), advance one `requestAnimationFrame`, assert `document.activeElement` is the surface's primary control and is not the `#pageViewport` element. Also assert the `Ctrl+F` find-input focus effect (App.tsx ~L317–319) is untouched.
- `test.w8.focus.one-ring-no-extra-halos` — read `src/App.css` as text (same deterministic pattern as `src/shell.test.tsx`): assert the `:focus-visible` rule is intact, and assert that no `0 0 0 1px` box-shadow remains on `.node.selected`, `.theme-card.on`, or `.layout-card` selectors.

### 4. Assumptions against current main (d4b4988)

- Item 4 is anchored to the current workspace model: `applyWorkspace` → `setWorkspace` + `wsActiveTab` + scroll restore (App.tsx ~L338–351), tab activation via `activateTabId` → `wsActivate` (`wsActivate` is `activateTab` from `src/lib/workspace`, App.tsx L43). There is no old `activate()` function to restore.
- `Ctrl+Enter` is *surface-scoped*: when the active tab is not `workspace.canvas`, the key does nothing (it must not hijack Enter in editors). The registry `surface: "workspace.canvas"` field is the authority for that scoping.
- `Ctrl+W` must respect the existing last-tab protection in `closeTab` (App.tsx ~L484–495 / the keep-tab branch at ~L1103) — it closes the *active* tab only.
- Item 12's external-URL find already goes through the Tauri `webview_find` invoke (App.tsx ~L294–309); this change adds no iframe find and no new index — the assertion is that the count stays and the first match scrolls into view.
- Item 13 explicitly forbids a bookmark database: the existing `bookmarks` state + `saveBookmarks` (localStorage) is the whole persistence story.
- Item 29 scopes to the three selectors above; `.ws-tab.selected`'s `inset` ring and `.picker-highlight` (L318) are out of scope and must survive.

### 5. Gates and rollback

Gates (WDAC-safe `bun x` variants per the shared context): `bun x tsc --noEmit`, `bun x tsc --noEmit -p tsconfig.engine.json`, `bun x vitest run`, `bun x vite build`, `bun run validate`, `bun run oujiji`, `bun run emit:check`. Rust is not touched; no `cargo test --lib` required. Because `src/assets/design/registry.json` is an authoring source for derived artifacts, `bun run oujiji` plus `bun run emit:check` must pass after the commands edit; if `emit:check` reports drift in `spine/`/`ludvig/`/`docs/`, run `bun run oujiji:emit -- --write --change change.derived.artifacts.1` and re-check. Rollback: revert the five files to `d4b4988` state; no emitted file is ever hand-edited.

### 6. Definition of done

All eight tests green under `bun x vitest run`, all evidence commands green, and a `release-critic` verdict (this contract's author never verifies its own work). Status advances `draft → approved → active → verified` per the change-contract lifecycle.
