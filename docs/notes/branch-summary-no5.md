# Branch summary — `origin/no5` "Add widgets and refine search experience"

- Branch: `origin/no5` @ `43b6e17` (detached; 1 commit ahead of merge base `ba27fe6`).
- Local `no_8` is 1 commit ahead of `origin/no_8` (`a2ca652` "feat: frameless window controls, hidden bookmarks bar, browser gap research").
- Reviewed read-only: `git diff ba27fe6..origin/no5` — 27 files, +1496 / −322. Full diff archived at `C:\Users\gabri\AppData\Local\Temp\opencode\no5-branch5-diff.txt`; a review worktree at `C:\Users\gabri\AppData\Local\Temp\opencode\topos-no5` was used during review and removed afterward (`git worktree list` confirms only the main repo).
- One-line: a design-system + feature pass that adds draggable, resizable search-result widgets, a redesigned search page, tokenized chrome, new font presets and Rust-side search racing. Broadly matches "pretty large change… mostly UI scaling".

---

## Feature diffs — new user-visible features

1. **Widgets** (new) — `src/lib/widgets.ts`, `src/WidgetBoard.tsx`, `App.tsx`
   - Place live search results in draggable, resizable panes over the browser view. Persisted under kv key `widgets.v1`; each widget becomes a tab (`widget.<id>`) with an icon + title; panes snap to a 16px grid, are pointer-captured while moving/resizing, close via the tab or a × button, and highlight when focused.
   - Natural language: omnibox "display weather in Paris in a widget" / "updates on X from the market, display them in a widget" → `parseWidgetAsk` → `placeFromAsk` builds the widget with live search results.
   - `place_widget` agent tool (`src/lib/tools.ts`, `src/lib/agent.ts`) — the agent can create one; palette gains "Show widget X" entries; widget tabs get an Ethos capability (`widget.focus`) and a plugin manifest; widget tabs survive "close other tabs" (only the target is kept).
   - Benefits: gives users movable scratchpads of live results without leaving the window; agents can surface data in the window on demand.

2. **Redesigned search page** — `src/modules/Search.tsx`, `src/lib/searchView.ts`, `lib.rs`
   - `presentResults`: dedupes by canonical URL, extracts host, clips title (90) / snippet (160). New `.search-hit` cards (host, title, snippet) and a `.search-status` line ("N results · engine").
   - 60 s in-memory cache per (provider, instance, query); a `req` ref guards races between typed queries.
   - Rust: `web_search` races the chosen provider against one alternate (`connect_timeout` 2 s, total 4 s, 3 retries), parsing refactored (`parse_google_html`, `href_above`, `snippet_in_result`, `tidy_text`).
   - Benefits: faster results, less noisy copy (no duplicates, HTML cleaned), clear status; still fast because of caching.

3. **Design system** — `src/assets/design/theme.chrome.json` (new), `theme.hc.json` (new), `type.ludvig.json` (new), `src/lib/design.ts`, `src/lib/designCustom.ts`, `App.css`
   - Chrome tokens (spacing/springs/radii incl. new `--pill-radius`, `--pal-radius`, `--picker-radius`, elevation shadows, scrims, bg patterns grid/dots/aurora/weave, `--edge`) move out of `App.css` into `theme.chrome.json`; `--shadow-widget(-focus)` used by the widget panes.
   - New/changed knobs in `applyDesign`: `saturation` (0–1.5, applied to color tokens), `opacity` (0.35–1, applied to surface tokens), `applyChrome()` after saturation, `paintSolid()` keeps an opaque frame behind translucent surfaces, `main.tsx` applies the design before first render, v1→v2 settings migration (e.g. saved saturation 1.0 → 0.75).
   - New font presets from `type.ludvig.json`: `borders` (main), `bricolage`, `inter`, `system`, `serif`; FONT_PRESETS derived from the blob instead of hardcoded.
   - `applyContrast()` + `theme.hc.json`: high-contrast palette; `showTokens` defaults to `true` in DesignView; accent/token inputs fall back to theme colors when empty.
   - Benefits: single source of chrome tokens, calmer/more controllable saturation & opacity, premade palettes, consistent high-contrast mode.

4. **Chrome refinements** — `App.tsx`, `App.css`
   - Tabs now flex (`flex: 1 1 0`, min 48 px, max 168 px) instead of fixed 148 px — the tab strip takes more titlebar space.
   - `data-tauri-drag-region="deep"` on `header.titlebar` and `data-tauri-drag-region` on `.app-frame` — replaces the removed manual `titlebarDrag` / `titlebarDoubleClick`.
   - Tokenized everywhere instead of hardcoded values: palette/a11y/bottom-bar/find shadows, `--on-highlight`, close-button states, `--edge`, Canvas edges now use `--function` (was `#4f7cff`).
   - `.page-viewport` becomes `overflow:hidden` with a new `.page-scroll` scroller; `.page.search-fill` for the search page.
   - Benefits: consistent chrome, token-driven radius/spacing, easier updates, and more real drag-region coverage in the titlebar.

5. **Docs** — `../issues.md` (+264), `../PLAN.md` (+85): new "Topos polish issues" backlog (32 failure items: spring padding, fill gaps, type ramp…) and "Topos polish plan" (28 improvements, impact/score matrix).

## Functional diffs — internal / behavior changes

- `App.tsx`: widget lifecycle (place/move/resize/close/focus), widget tabs render with icon + title, `topos://widget/<title>` omnibox URLs navigate to the widget tab, `tab.others` drops other widgets, plugin menu `widget.<id>:show` navigates to the widget, `applyDesign(design, a11y.hc)`.
- `storage.test.ts` / `tools.test.ts` / `menu.test.ts`: notes_highlight_search returns snippets and skips misses, `searchNotes("")` → `[]`; tool set gains `place_widget`; `matchToken` negative case.
- `main.tsx`: applies the design at startup.
- `agent.ts`: system prompt line for `place_widget`.
- Font preset change: the new `bricolage` preset (`type.ludvig.json` line 16) uses a family spelling different from the previous main preset (`src/lib/designCustom.ts` line 78) — the two names differ and a wrong name silently falls back to the default font, so recommend verifying the exact family name against fonts.google.com (the user suggests the Brice family might be the name used by the new preset — check the Google Fonts specimen page for the exact name before keeping either spelling). `index.html` now requests the new family name in its Google Fonts link list.

## User preferences (from review)

- Double-click to maximize the window is implemented on `no_8` (`titlebarDoubleClick` → `win.toggleMaximize()`; regression-tested as `test.window.drag.maximize`) — keep.
- The user wanted all the new design options (saturation, opacity, scale, radius, fonts, themes) to live in the **Ludvig blob** — recommend authoring design knobs in the Ludvig blob (e.g., `type.ludvig.json` / `theme.*.ludvig.json`) rather than as TS defaults in `designCustom.ts`, and wire the blob through `applyDesign` accordingly.
- `main` Icon.tsx already has the `box` icon the new widget tabs use (`src/Icon.tsx` line 17 — unchanged by the branch).

## Recommendations — keep vs discard

**KEEP**
- Widgets (movable results = real value; self-contained; tested).
- `place_widget` tool + omnibox grammar ("display … in a widget", "updates on … from the market").
- Search page rework (faster + cleaner; caching is keyed by provider/instance/query — safe).
- Design-system extraction (kills App.css sprawl; tokens over hardcoded values).
- Tab flex + drag regions on the titlebar.
- High-contrast theme + `applyContrast()`.
- Double-click-to-maximize on the titlebar — implemented on `no_8` (`titlebarDoubleClick` → `win.toggleMaximize()`; regression-tested as `test.window.drag.maximize`). No change needed for no5.

**DISCARD / revisit**
1. (n/a — double-click maximize is kept; see KEEP.)
2. Redundant HC application: `App.tsx` still toggles a `hc` class on `document.body` AND `applyDesign(design, a11y.hc)` applies `theme.hc.json` via `applyContrast()`. Pick one — the body class is likely the redundant path.
3. `theme.hc.json` descriptor tokens (`--density`, `--contrast`, `--intensity`, `--edges`, `--opacity-*`, `--background-mode`…) are authored but `App.css` uses none of them — either wire them in or drop them.
4. `data-tauri-drag-region="deep"` on `.app-frame` means mousedown anywhere in the browser area (outside interactive elements) drags the window — test against the original complaint ("dragging doesn't work") and text selection conflicts; if it feels wrong, drop the app-frame region and keep the titlebar one.
5. The new `bricolage` font preset's family name — verify the exact Google Fonts family name (`index.html` and `type.ludvig.json` changed the family name; a wrong name silently falls back to the default font).
6. Re-verify `index.html` font list matches every preset string in `type.ludvig.json` (requests must equal the preset names or fonts silently don't load).

## Verification notes (read-only)
- Feature set: 27 files, +1496/−322 — dominated by App.tsx (+186/−35), designCustom (+51/−72), App.css, lib.rs (+201/−79), new `widgets.ts` (87), `WidgetBoard.tsx` (75), `searchView.ts` (70).
- The branch's `web_search` hot-path changes are in the Rust runtime (`lib.rs`); the rest is TS/CSS/docs.
