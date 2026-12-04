# Topos Design v5 — Borders browser workspace

A browser-first UI driven by the **Borders** Obsidian community theme (`obsidian-html.html`). The chrome is Obsidian-Borders (titlebar tab strip, far-left ribbon, collapsible sidebar card, main card, bottom status/tool bar), but the main card is a **real browser**: tab strip, back/forward/reload/home, a primary omnibox, a bookmarks bar, and a page viewport. Topos capabilities are registry-driven. No Greek names appear in visible chrome.

Status: design only. No application source changed by this document.

## 0. Source of truth

| File | Role |
|---|---|
| `design/preview.html` | Interactive v5 prototype (Borders frame + browser chrome, registry-driven). |
| `design/registry.ludvig.json` | Spine: driver, shell slots, surfaces, nodes, tools, commands, policy, motion, delight. |
| `design/theme.ludvig.json` | Default washed-teal theme (Ludvig blob; the `wash` variant). |
| `design/theme.deep.ludvig.json` | Dark deeper-teal alternate. |
| `design/theme.roses.ludvig.json` | Dusty-rose alternate. |
| `design/theme.forest.ludvig.json` | Forest-canopy dark green alternate. |
| `design/theme.ink.ludvig.json` | Ink-navy dark blue alternate. |
| `design/theme.plum.ludvig.json` | Plum-dusk dark violet alternate. |
| `design/theme.sand.ludvig.json` | Sand-paper light warm alternate. |
| `design/theme.sky.ludvig.json` | Sky-daylight light cool alternate. |
| `design/theme.ember.ludvig.json` | Ember-hearth dark warm alternate. |
| `design/fonts/BlueOcean.ttf` | Wordmark/logo + terminal/log font. |
| `research/design-reference/grotesk-font-json.json` | Font family reference (why Schibsted Grotesk). |
| `C:\Users\gabri\Downloads\obsidian-html.html` | Primary visual driver — Borders theme export (chrome, spacing, icon language). |
| `C:\Users\gabri\Downloads\Oujiji — tools.html` | Secondary reference (Instrument Sans pairing). |
| `Z:\luxdev\ludvig\components\96220df5…png` | Attached Borders image reference. |

## 1. Visual driver fidelity (Borders)

- **Frame:** `--frame-bg` flat background. The frame is full-bleed: no outer padding, the central browser card has no border or radius, and the page viewport shares the frame background. Sidebars and the side panel are flush frame regions with hairline dividers, not rounded cards. Page content has no page-head strip, no card-in-card panels, and the home page has no shortcut tiles or stat cards.
- **Panel widths:** the left sidebar card and right side panel expose drag separators (`role="separator"`) with `ArrowLeft`/`ArrowRight` stepping and `Home` to reset; widths persist per side.
- **App opacity:** one `--app-opacity` multiplier on `#root` fades the whole app (chrome, panels, overlays, text) rather than selected surface tokens. The Tauri window is transparent so the desktop shows through.
- **Icon language:** Lucide 24×24 inline SVG, `stroke-width:1.75`, `fill:none`, round caps — the exact icon set in `obsidian-html.html` (folder, grid, search, bookmark, document, code brackets, clock, download, bot, brain, settings, box). No letter glyphs. Icons are looked up from `surface.icon` (a stable id) rendered through one `icon()` function.
- **Fonts:**
  - Wordmark/logo: **Blue Ocean** (`@font-face` from `fonts/BlueOcean.ttf`).
  - Display/headers: **Schibsted Grotesk** (neo-grotesk, variable — from the grotesk reference).
  - UI/body: **Instrument Sans** (the secondary reference's pairing).
  - Code/mono: **Cascadia Code**, JetBrains Mono fallback.
  - Logs/terminal: **Blue Ocean**.
- **Palette:** deeper washed teal, low saturation, no neon. Default `--function:#2b585e`, frame `#cbdedb`, soft accent `#d5e9e4`. Nine presets ship: deep teal, forest canopy, ink navy, plum dusk, ember hearth, washed teal, sand paper, sky daylight, dusty rose.

**Amendments (2026-12-04, `change.docs.postpolishsync.1`).**

- **Fonts.** The Borders pairing is a selectable preset, not what the app paints first. `DEFAULT_DESIGN.font` is `"system"` in `src/lib/designCustom.ts`, so first paint uses the system preset (`system-ui, -apple-system, "Segoe UI", sans-serif`) and makes no webfont request; `index.html` no longer links the Google families. The five presets (`borders`, `bricolage`, `inter`, `system`, `serif`) are declared under `presets.typography` in `design/theme.ludvig.json`, are chosen in Design, and a chosen preset fetches only its own families. The Blue Ocean wordmark stays a local `@font-face` in `src/App.css`. Moved by `change.polish.w6.paint.1` ([contract](../runbook/changes/change.polish.w6.paint.1.json), commit `e3ac9af`).
- **Work card shadow.** `.browser-card`, the `<main>` work container, still has no border or radius, and since `e3ac9af` it carries one shadow (`box-shadow: var(--shadow-search)` in `src/App.css`). None of them gains a shadow: `.page` has no border, `.panel` has only a 1px top hairline, `.notes-list` has only a 1px right hairline and `.code-editor` keeps its flat 1px border (`src/App.css`). This sentence replaces "stay flat 1px borders", which was too broad (`change.docs.repaircloseout.1`). Same contract, `change.polish.w6.paint.1`.
- **Chrome blur.** The title bar, bookmark bar and bottom bar share one `backdrop-filter: blur(10px)` over the `--menu` fill. Under high contrast (`body.hc`) the blur is removed and the bars are opaque. The page, editor and canvas pane children gained no backdrop filter in that change. Four other rules keep their own blur: `.summary-pane` (`blur(12px)`), `.canvas-toolbar` (`blur(16px)`), `.canvas-controls` (`blur(22px) saturate(160%)`) and `.canvas .minimap` (`blur(12px)`). This sentence replaces "The work surface never gains a backdrop filter", which dropped those four (`change.docs.repaircloseout.1`). Same contract, `change.polish.w6.paint.1`.

## 2. Browser-first chrome (the whole point)

This is a browser with a workspace inside it, not a tool-selection dashboard.

- **Tab strip** — workspace tabs in the titlebar (New Tab, Notes, Canvas, Agent), clickable, closable, keyboard `Ctrl+Tab` / `Ctrl+Shift+Tab`. Opening a search result adds a background `ext:` tab named after its host, so the search page stays in the center. The `+` control at the end of the strip (`Ctrl+T`) opens a new tab and focuses the omnibox.
- **Navigation toolbar** — back, forward, reload, home, then the omnibox.
- **Omnibox** — the primary, obvious search and the home search bar. The New Tab page renders the same omnibox styling with its own input, so clicking it keeps focus on the home page; submitting it opens the search page with the query. The titlebar omnibox starts empty on home, shows the active query on the search surface, and selects all on focus. The search provider is an inline, borderless select inside the bar. Typing suggests prior queries and known hosts from saved history. Accepts `topos://` addresses, plain search terms (open the search page), and `https://` URLs. Shortcuts `Ctrl+L` / `Ctrl+/`. Bookmark star + go button inline.
- **Profile menu** — the top-right profile icon opens theme, whole-app opacity, provider, search layout and a link to the Design token editor. The Design page remains the token editor.
- **Bottom toolbar** — history, bookmarks, the search-layout pills and live status sit in the bottom frame bar. The bar is a layout row, not an overlay, so its expansion shrinks the workspace body and the left-ribbon toggle rises with it. The ribbon omits the home globe, search, history and bookmarks.
- **Accessibility** — high contrast, reduced motion and text scaling live in Settings. There is no accessibility button in the header and no A11Y readout in the status bar.
- **Bookmarks bar** — hidden by default under navigation, from one persisted bookmark store seeded by `chrome.bookmarks`; `Ctrl+Alt+M` or the command palette shows or hides it and the choice persists; starring a page adds it to the same store; `Ctrl+D`.
- **Page viewport** — a real scrollable page area with `topos://` pages (New Tab, Search, History, Notes, Canvas, Code, Agent, Memory, Settings, Extensions) and side-panel pages (Bookmarks, Downloads). Search results default to the Cards layout; Compact, Magazine, Split view, Reader and the original Classic list are selectable from the bottom toolbar, profile menu or Design and persist.
- **Find in page** — `Ctrl+F`, live match count.
- **Left panel** — the original sidebar behaves as an auto-hiding status/tool bar: **bottom bar** peeks at 28px with live status (run state, real node/history/note counts) and springs open on hover/focus or when pinned (`Ctrl+B`), with grouped surfaces + tools and a filter. The collapsible sidebar card is secondary (`Ctrl+Shift+B`), and its bottom edge carries the bottom-toolbar toggle.

**Amendments (2026-12-04, `change.docs.postpolishsync.1`).**

- **Provider select.** The omnibox no longer contains a provider select. `change.polish.w3.one.search.1` ([contract](../runbook/changes/change.polish.w3.one.search.1.json), commit `7de9296`, merged in `70323a7`) removed it, and `src/searchOmnibox.test.tsx` asserts that `.omni-provider` is absent. The provider is chosen in the profile menu (`Search provider` select in `src/ProfileMenu.tsx`) and in Settings under Search → Search provider (buttons in `src/PageViews.tsx`). The stored provider still drives the omnibox search and the cache key, and the results page shows it as a label in its status line. The results page itself renders one list with no form or input.
- **Bookmarks bar.** The bar does not render on work surfaces. `src/App.tsx` gates it on `bookmarksVisible && !isWorkSurface(activeSurface)`. Moved by `change.polish.w4.chrome.gets.out.1` ([contract](../runbook/changes/change.polish.w4.chrome.gets.out.1.json), commit `cf9acdb`).
- **Search results.** A search result opens in the current tab. Only Ctrl-click or Cmd-click adds a background tab; a tab opened with Shift is a foreground tab. `openResult` in `src/modules/Search.tsx` (lines 149 to 152) and the `test.search.result.currenttab` case in `src/shell.test.tsx` (lines 589 to 624) show this, so the Tab strip sentence above describes earlier behaviour. Corrected under `change.docs.repaircloseout.1`.

## 2.1 Saved history, projects and topics

- **Saved log** — every search and every opened result appends query, URL, host, provider, time and the active project id to `topos.history.log.v1` (capped at 500). The old session surface stack is gone.
- **Grouping and filter** — the History page groups by date, site, project and locally derived topic, filters across every stored field, and offers **Run again** for saved searches and **Open** for saved results.
- **Projects** — a project is a named set of notes, one canvas and the searches recorded while it is active. Saving a note while a project is active links it; opening the canvas links it; searches carry the project id.
- **Topics** — query words are clustered locally inside a two-hour window. No model or network call labels history. A cluster can be renamed; names persist in `topos.history.topicNames.v1`.
- **Real chrome** - Downloads records desktop-bridge opens/saves and finished native webview downloads; Memory counts notes, canvas nodes, history, projects and bookmarks; the bottom bar reports real node/history/note counts instead of fixed samples.

## 2.2 Infinite canvas

The Canvas surface is a world, not a fixed box. `.canvas` is the viewport; `.canvas-world` carries `translate(pan.x, pan.y) scale(zoom)`. Dragging the background pans, the wheel zooms around the pointer, the dot grid follows the pan/zoom, **Fit** frames the graph and **100%** resets. Nodes spawn at the viewport center in world coordinates, so the canvas has no fixed bounds; edges are drawn in screen space so they never clip.

## 2.3 Page tools, IDE and the Brain

- **Page tools sub-menu** — modules render their toolbar through `PageTools`, which portals into `#pageToolsHost` under the address bar. Standalone module renders fall back inline. Code, Canvas, Notes and Agent use the sub-menu; pages without tools render no empty row.
- **Code IDE** — `.ide` is a full-height grid: activity rail, explorer with open editors and recent files, tabs, breadcrumbs, line-number gutter, code textarea, minimap and a status bar with Ln/Col, language and dirty state. The Code page uses `page-ide` (no page padding).
- **Research agent** — one thread per question: question block, answer, source cards, research trail and related questions. Settings are a flat drawer; the composer is the only bottom bar. `Remember` writes an answer into Brain memory.
- **Brain** — memory facts and context toggles live in `src/lib/brain.ts` (`topos.brain.memory.v1`, `topos.brain.context.v1`, `topos.brain.profile.v1`, `topos.graph.settings.v1`). The Agent rail shows the compact graph and memory; the Brain page is the full manager with an editable profile, top topics, memory cards/timeline, contacts/objects summaries and source toggles. The graph is a deterministic 3D projection of notes, canvas nodes, history sites, bookmarks and memories with keyword bridges; it supports orbit, pan, wheel zoom, full screen, fit and adjustable node size, link length, link tension, labels and link-type visibility. No model labels it.
- **Settings and Extensions** - Settings is a full page with General, Search, Privacy and Advanced tabs; Design is one standalone page with no duplicate Appearance sub-page. Extensions presents registry modules, nodes, tools, commands and plugin menus in table or card view with filters and group-by group/type/permission.
- **Canvas inspector** — the right inspector collapses from page tools; JSON view shows the selected node or the whole graph.

**Amendments (2026-12-04, `change.docs.repaircloseout.1`).** Code, Notes and Agent use the page tools sub-menu; Canvas does not. `src/modules/Code.tsx`, `src/modules/Notes.tsx` and `src/modules/Agent.tsx` import `PageTools` and `src/modules/Canvas.tsx` does not (last changed in `4de5894`). The shell still renders the host, `#pageToolsHost`, at `src/App.tsx` line 2040. The sentence above is kept as written.

## 3. Registry-driven architecture

`design/registry.ludvig.json` is the single spine. Code renders it; nothing is hardcoded in the renderer.

- `shell.slots` — titlebar, navigation, bookmarksbar, ribbon, sidebar, main, sidepanel, bottombar.
- `surfaces` — stable English ids, label, glyph, `icon`, group, placement, key, entry, capabilities, permissions, panels. Each declares capabilities/permissions but **grants no authority**.
- `nodes` — graph node types with ports, capabilities, permissions.
- `tools` — default tools (`web_search`, `cron_search`, `scheduled_search`, `node_map_search`, `notes_highlight_search`, `notes_list`, `canvas_run`, `file_read`, `file_write`) plus optional ones (`computer.screenshot`, `http.request`, `model.council.broadcast`).
- `commands` — palette + keyboard commands (`Ctrl+K`, `Ctrl+L`, `Ctrl+/`, `Ctrl+F`, nav, bookmark, bottom/sidebar toggles, theme/contrast/motion, settings).
- `policy` — Ethos modes, resource limits, accessibility, motion.
- `delight` — patterns + 20 applied principles.

Naming: Greek names are filesystem/internal aliases only; visible chrome uses plain language and stable English ids.

## 4. Ludvig blob conventions

`theme.*.ludvig.json` and partial `surface.theme` overrides follow:

- `--` CSS custom property keys only.
- Semantic groups: `theme.base`, `theme.styling`, `theme.typography`.
- Nested `gradient` / `pattern` / `opacity` objects.
- Empty string `""` means inherit (no override emitted).
- Partial surface/node overrides apply over the active theme.
- `codexTheme` mirrors the palette for code surfaces.

Theme cycling applies the full blob to `:root`; the default theme has no hardcoded surface accent overrides, so `--function` changes across the nine-theme order (deep → forest → ink → plum → ember → wash → sand → sky → roses).

## 5. Spring padding (signature motion)

Registry: `policy.motion.springPadding`.

| Token | Value |
|---|---|
| `--spring-pad-rest` | `8px` |
| `--spring-pad-open` | `13px` |
| `--spring-duration` | `460ms` |
| `--spring-ease` | `linear(...)` multi-stop spring (overshoot then settle) |

Applied to: omnibox, bottom bar peek/expand, sidebar tree items, bookmark chips, frequent shortcuts, tabs, and page transitions. Focus/hover/interaction expands padding with spring easing and settles. Respects reduced motion (`body.reduce` and `prefers-reduced-motion`) by disabling transitions/animation.

**Amendments (2026-12-04, `change.docs.postpolishsync.1`).** The "Applied to" sentence above no longer matches the stylesheet or the registry. `change.polish.w7.motion.once.1` ([contract](../runbook/changes/change.polish.w7.motion.once.1.json), commits `3f0c6e4` and `28323c1`) made these changes:

- `policy.motion.springPadding.appliesTo` in `design/registry.ludvig.json` now lists exactly the five selectors whose rules transition `--spring-pad-rest` to `--spring-pad-open` on `--spring-duration` and `--spring-ease`: `.bb-peek` (bottom bar peek), `.nt-omni` (New Tab search), `.omnibox` (address bar), `.page` and `.tree-item`. Bookmark chips, frequent shortcuts and tabs are not in that list.
- The page transition is a CSS `@starting-style` rule in `src/App.css`: `.page` opens at `--spring-pad-rest` (`8px`) and transitions to `--spring-pad-open` (`13px`). No opacity or transform takes part, so a page is visible on its first frame. The full-bleed variants (`.page-web`, `.page-home`) keep their own padding and do not move.
- `@keyframes pageIn` no longer starts at opacity 0. The palette, context menu, approval card and profile menu slide in without fading. Search results, result cards, note rows and palette rows share one `rowIn` transform (200ms, no opacity).

## 6. Applied fun/delight principles (top 20)

Sourced from Whitney Hess' 20 principles, Microsoft's five delight patterns (Playful, Attractive, Natural, Personal, Empowering), NN/g's three pillars, Apple HIG, and microinteraction practice. Registry `delight.principles`.

| # | Principle | Where it shows up |
|---|---|---|
| 1 | Stay out of the way | Auto-hiding bottom bar/sidebar; omnibox always reachable. |
| 2 | Present few choices | One search field; grouped tools with filter. |
| 3 | Limit distractions | Quiet low-saturation palette; no neon. |
| 4 | Group related objects | Navigation + omnibox together; related panels in groups. |
| 5 | Visual hierarchy matches need | Page title → controls → content; clear card borders. |
| 6 | Familiar browser metaphors | Tabs, back/forward, address bar, bookmarks, find-in-page. |
| 7 | Obvious search | Omnibox + New Tab search + command palette. |
| 8 | Immediate feedback | Tab pop, run status, live find count, spring responses. |
| 9 | Spring padding | Signature motion across interactive surfaces. |
| 10 | Playful but purposeful | Spring overshoot, icon micro-transform, only on interaction. |
| 11 | Personality without noise | Blue Ocean wordmark, warm greeting, restrained color. |
| 12 | Warm, human microcopy | "Good to see you, Gabe." / "your trail starts here." |
| 13 | Delightful progress | Canvas run animates node status + streaming log. |
| 14 | Reversible by default | Star/unstar, pin/unpin, theme cycle, edit/preview. |
| 15 | Reduce perceived latency | Instant client-side rendering; no blocking spinners. |
| 16 | Visible status and next step | Bottom bar status + hint ("Ctrl+B pins · Ctrl+L searches"). |
| 17 | Surprise used sparingly | One signature easing, one brand flourish. |
| 18 | Personalisation the user controls | Themes, text scale, contrast, motion toggles. |
| 19 | Empowerment over decoration | Every flourish maps to an action or state. |
| 20 | Credibility through transparency | Visible tool calls, grants, audit, sources in agent. |

## 7. Accessibility

- Target **WCAG 2.2 AA**, enhanced **AAA** high-contrast mode.
- Visible 2px focus ring; ≥28px targets.
- Live-region announcements for navigation/theme/motion changes.
- Reduced motion toggle (`Ctrl+Shift+M`) + `prefers-reduced-motion`.
- Text scales `[1, 1.125, 1.25, 1.5]` (`A-` / `A+`).
- Full keyboard operation (palette, nav, tabs, tools, find, toggles).
- No color-only signals (icons + text labels + status text).

## 8. Acceptance checklist (design + future implementation)

Browser-first:
- [x] Obvious omnibox / address bar + search (also on New Tab).
- [x] Tabs, back/forward/reload/home, bookmarks bar, real page viewport.
- [x] Find in page with match count.
- [x] Left panel replaced by auto-hiding bottom status/tool bar; sidebar secondary.

Borders fidelity:
- [x] Borders frame tokens, card borders, ribbon, tab strip.
- [x] Lucide SVG icons from `surface.icon`, no letter glyphs.
- [x] Blue Ocean wordmark/logo; Schibsted Grotesk + Instrument Sans; Cascadia Code; Blue Ocean logs.
- [x] Deeper teal (~20% deeper), low saturation, no neon.

Registry + Ludvig:
- [x] All surfaces/nodes/tools/commands/shell slots/policy/themes declared in JSON.
- [x] Renderer reads registry; no hardcoded surfaces/colors.
- [x] `--` keys, semantic groups, nested gradient/pattern/opacity, empty = inherit, partial overrides.

Fun + motion:
- [x] Spring padding (8→13px, 460ms spring) on omnibox, bottom bar, tree items, chips, shortcuts, tabs, pages.
- [x] 20 applied principles documented and visible.
- [x] Reduced-motion respected.

A11y:
- [x] WCAG 2.2 AA target, AAA option, focus ring, 28px targets, live region, 4 text scales, keyboard-only, no color-only signals.

Functional checklist (implementation target, after approval):
- [ ] Default web search; notes in `localStorage`.
- [ ] SearXNG integration.
- [ ] Notes + code file open/edit/save.
- [ ] Canvas code execution with resource limits/checkpointing.
- [ ] Perplexity-style agent: sources, steps, related questions, custom base URL/key/model/system prompt.
- [ ] Default tools list active; Ethos grants authority (registry declares only).
- [ ] Installed plugin adapts UI via Ethos grants; default self-edit `approval required`, diff/preview/revert.

**Amendments (2026-12-04, `change.docs.postpolishsync.1`).** Three checked lines above no longer describe the build:

- "Schibsted Grotesk + Instrument Sans" is the optional `borders` font preset. The default preset is `system`, so first paint makes no font request (section 1, `change.polish.w6.paint.1`).
- "Borders frame tokens, card borders" leaves out the one shadow now carried by `.browser-card`, and the blur now shared by the title bar, bookmark bar and bottom bar (section 1, `change.polish.w6.paint.1`).
- "Spring padding … on omnibox, bottom bar, tree items, chips, shortcuts, tabs, pages" is now the five selectors `.bb-peek`, `.nt-omni`, `.omnibox`, `.page` and `.tree-item` (section 5, `change.polish.w7.motion.once.1`).

## 9. Out of scope / decisions

- Rust-native Chromium (CDP/CEF) is the forward target; the current MVP uses Tauri 2 + WebView2 with one native child webview per web tab (no iframe). No C++ bridge tree.
- Memory is Topos-owned; Mneme is a registry label only.
- Model council aligned with Hermes + Perplexity; catalog source `codice_provider_model_catalog`. Not in MVP.
- Release = local `releases/` artifacts + committed installer; no GitHub remote/push/Release.
- Implementation (`topos/src`) is off-limits until explicit approval after design sign-off.
