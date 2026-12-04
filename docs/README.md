# Topos

Standalone plugin-ready agentic browser workbench. Rust (Tauri 2) host + React/TypeScript UI.

## Surfaces

- **Browser** — URL navigation with native child webviews per web tab (no iframe), so frame-blocking sites load; the full URL appears only in the address bar.
- **Search** — multi-provider search through the Rust backend: configured SearXNG (JSON API → HTML scrape), Google, then DuckDuckGo HTML and Bing HTML. Results merge across providers until the requested count is met. Each result is tagged with the provider that answered. The provider chain keeps default search working when one engine is blocked or rate-limited; point the instance selector at your own SearXNG for full SearXNG behavior. Multi-word queries also show an AI summary card (extractive, or model-generated when an Agent key is configured) and a collapsible right-edge pane.
- **Canvas** — infinite node canvas with palette drag/drop, pan, zoom, ports, minimap, auto-layout, undo/redo, multi-select and keyboard/context menus. Connect ports, edit code/query/prompt, run with per-node event log. Node kinds: input, search, code (JavaScript), note, llm, output. LLM nodes accept prompt, system, soul, variables, model and temperature; all are optional and support `{{input}}`, `{{var}}` and `{{node:Label}}`.
- **Notes** — browser `localStorage` storage with markdown preview, tags, search with highlights, import/export to files.
- **Code** — IDE for text and code files via native dialogs, with new pages, Prettier-on-save and a format command.
- **Agent** — Perplexity-style research loop: tool calling, source citations, step timeline, related questions. Custom base URL / key / model / system prompt / max steps.

## Workspace

- **Full-bleed focus pane** — the browser card has no border or radius and the frame has no outer padding, so the page viewport reaches the window edges. Sidebars and the side panel are flush regions with hairline dividers; page content has no header strip and no card-in-card panels.
- **Resizable panels** — the left sidebar card and right side panel have drag separators; `ArrowLeft`/`ArrowRight` step the width and `Home` restores the default. Widths persist per side.
- **One omnibox** — the titlebar address bar is the main search input and always shows the full URL of the active page (`topos://newtab`, `topos://notes`, `topos://search?q=...` or a complete web URL). The New Tab page shows the same omnibox styling with its own input, so clicking the home search bar keeps focus there instead of jumping to the titlebar; submitting it opens the search page. The provider is an inline borderless select, and typing suggests prior queries and known hosts. The `+` tab control (`Ctrl+T`) opens a new tab and focuses the titlebar omnibox.
- **Profile menu** — the top-right profile icon holds theme, whole-app opacity, provider, search layout and a link to the Design token editor.
- **Toolbars** — page-specific tools render in a sub-menu under the address bar (Code: open/save; Canvas: nodes/run/zoom/inspector/JSON; Notes: save/export/preview; Agent: new thread/settings/brain). The bottom bar is a frame layout row, not an overlay, so the left-ribbon toolbar toggle rises with it when it opens. History, Bookmarks, the search-layout pills and live status sit in that bar; the ribbon omits the home globe, search, history and bookmarks.
- **Settings** – a full Settings page with General (permission mode, accessibility, workspace links), Search (provider and layout), Privacy & data (counts, clear history, reset bookmarks) and Advanced (grants, limits, motion). Design is a single standalone page; there is no duplicate Appearance sub-page.
- **Extensions** — registry modules, nodes, tools, commands and plugin menus with table and card views, filters, group-by group/type/permission, plugin permissions, grants and macros.
- **Code IDE** — the Code page is an IDE-style workspace: explorer with open editors and recent files, editor tabs, breadcrumbs, line-number gutter, minimap, new-page command, Prettier formatting and a Ln/Col language status bar.
- **Research agent + Brain** — the Agent page is one research thread with sources, a collapsible research trail, related questions and a Brain rail. The Brain rail and Brain page manage remembered facts and context toggles for notes, canvas, history and bookmarks, with a local Obsidian-style 3D context graph (orbit, drag/pan, wheel zoom, full screen, fit, adjustable node size/link length/tension/link types). The Brain page adds an editable profile summary, top topics, memory cards, a timeline, contacts/objects summaries, pin/delete and memory-kind intake.
- **Saved history** — every search and opened result is stored with query, URL, host, provider, time and project. The History page groups by date, site, project or locally derived topic, filters, and can re-run saved searches. Topics never call a model.
- **Saved bookmarks** — the registry list and user stars share one persisted store, so bookmarks survive restart.
- **Search layouts** — Cards (default), Compact, Magazine, Split view, Reader, and the original Classic list as a backup. Selectable from the bottom toolbar, profile menu or Design; the choice persists. A search result opens in the current tab; Ctrl-click or a command opens a new one. Multi-word queries show an AI summary card and the right-edge summary pane.
- **Nine themes** — deep teal, forest canopy, ink navy, plum dusk, ember hearth, washed teal, sand paper, sky daylight, dusty rose. `Ctrl+Shift+E` cycles.
- **Whole-app opacity** — one `--app-opacity` multiplier on `#root`; the Tauri window is transparent, so reducing it reveals the desktop instead of dimming selected panels only.
- **Real chrome** – Downloads records files opened or saved through the desktop bridge and finished native webview downloads; Memory and the bottom bar read real notes, canvas, history, project and bookmark counts.

**Amendments (2026-12-04, `change.docs.postpolishsync.1`).**

- **Search provider.** The address bar no longer holds a provider select. `change.polish.w3.one.search.1` ([contract](../runbook/changes/change.polish.w3.one.search.1.json), commit `7de9296`) removed it. Choose the provider in the profile menu (`Search provider`) or in Settings under Search. The stored provider still drives search and the cache key, and `src/searchOmnibox.test.tsx` asserts that the omnibox has no provider select while the profile menu has one. The results page renders one list and no query or provider controls of its own.
- **Fonts.** The default font preset is `system`, so first paint makes no webfont request. The Borders, Bricolage, Inter and Editorial serif presets are selectable in Design and are fetched only when chosen (`change.polish.w6.paint.1`, [contract](../runbook/changes/change.polish.w6.paint.1.json)).
- **Bookmarks bar.** The bar does not render on work surfaces such as code, canvas, notes, search and agent (`change.polish.w4.chrome.gets.out.1`, [contract](../runbook/changes/change.polish.w4.chrome.gets.out.1.json)).

## Default tools

`web_search`, `cron_search`, `scheduled_search`, `node_map_search`, `notes_highlight_search`, `notes_list`, `canvas_run`, `file_read`, `file_write`.

All are enabled by default; the agent exposes them as OpenAI-compatible function tools.

## Commands

```bash
bun install
bun run dev          # Vite only
bun tauri dev        # full app with hot reload
bun run test         # deterministic Vitest suite (src + engine)
bun run test:watch   # watch mode
bun run build        # typecheck + frontend build
bun run validate     # doc / spine / ludvig validation
bun run oujiji       # regenerate engine/oujiji/out/*
bun run oujiji:accept # regenerate and refresh the committed baseline
bun run check        # build + test + test:validate + validate + oujiji + emit:check
bun tauri build      # production installers
```

Installers land in `src-tauri/target/release/bundle/`:
- Windows x64: `nsis/topos_0.4.0_x64-setup.exe`
- Windows ARM64: `nsis/topos_0.4.0_arm64-setup.exe`
- Linux x64: `appimage/topos_0.4.0_amd64.AppImage` and `deb/topos_0.4.0_amd64.deb`

The `release` workflow builds Windows x64, Windows ARM64 and Linux x64 from a `v*` tag and
publishes the installers plus `SHA256SUMS.txt` on GitHub Releases. The current release is at
https://github.com/LuxDevNet/topos/releases/tag/v0.4.0. Local copies remain under `releases/`.

## Data

- Notes and settings: browser `localStorage` (web-store sync is a later option).
- Canvas graph: `localStorage` key `topos.graph`.
- SearXNG instance: `localStorage` key `topos.searx.instance` (default `https://searx.be`). If it is blocked, search automatically falls back to DuckDuckGo and Bing.
- Panel widths: `topos.panel.left.width` / `topos.panel.right.width`.
- Workspace: `topos.workspace.v2` (tabs, active page, groups, per-tab history); scroll: `topos.workspace.scroll.v1`.
- Downloads: `topos.downloads.v1`; IDE formatting: `topos.ide.formatOnSave`.
- Search layout: `topos.search.layout`; design settings (theme, opacity, tokens): `topos.design`.
- Saved history: `topos.history.log.v1`; projects: `topos.history.projects.v1`; active project: `topos.history.activeProject.v1`; topic renames: `topos.history.topicNames.v1`.
- Bookmarks: `topos.bookmarks.store.v1` (seeded from the registry once, then user-owned).
- Brain memory: `topos.brain.memory.v1`; context toggles: `topos.brain.context.v1`.
- Agent settings: `localStorage` key `topos.agent`.

Secrets (API keys) stay in the webview config; the Rust backend proxies LLM calls to avoid CORS. Never put keys in prompts.

## Tests

- `bun run test` — the deterministic Vitest suite covering canvas execution, notes storage, tool
  registry, design tokens, Ethos grants, graph storage, the agent loop, menu ranking, UI surfaces
  and the Oujiji scanners. The current count is printed by the command and inventoried in
  `engine/oujiji/out/test-matrix.json`; it is deliberately not hard-coded here.
- `cd src-tauri && cargo test --lib` - Rust unit tests for search parsers, cross-provider merge, URL decoders and webview script safety.
- Live search check (needs network): `cd src-tauri && cargo test --lib live_search -- --ignored --nocapture`

When the network is rate-limited, providers may return captcha/anomaly pages; the chain continues and the test still passes because real results are returned.

## Development runbook

Start at [AGENTS.md](../AGENTS.md) and [runbook/README.md](../runbook/README.md). The runbook is
tool-agnostic and machine-indexed by `runbook/registry.json`: 11 agents, 18 skills, 10 workflows and
15 contracts. Every contract carries an explicit definition of success with assertions and
evidence commands. Read a source of truth before changing it; never edit it to make a test pass.

## Handoff and improvement skill

- [HANDOFF.md](HANDOFF.md) records the Topos 0.3.0 state, the 15 proposed outcomes, verification and open boundaries.
- The portable **improve** skill pack lives in `lux-pack/pools/improve`: evidence-first product review producing 5 features, 5 customizations and 5 bug fixes, with a validated proposal and HANDOFF.
- Validate a proposal with `node <lux-pack>/pools/improve/skills/improve/scripts/validate-outcomes.mjs <outcomes.json>`.

## Branch summaries

Read-only reviews of open remote branches, written up in [branch-summary-*.md](notes/branch-summary-no5.md).

### origin/no5 — "Add widgets and refine search experience" (@43b6e17, vs merge base ba27fe6)

A design-system + feature pass on top of `no_8`:

- **Features:** draggable, resizable search-result widgets (persisted, tabbed, focus-highlighted) placed from the omnibox grammar ("display … in a widget", "updates on … from the market") or by the `place_widget` agent tool; a redesigned search page with host/snippet cards, a status line and a 60s per-(provider, instance, query) cache; Rust `web_search` now races two providers with short timeouts; chrome tokens (radii, elevations, scrims, bg patterns) move into `theme.chrome.json` with new saturation/opacity design knobs and a high-contrast theme; new font presets (`borders`, `bricolage`, `inter`, `system`, `serif`).
- **User preferences:** double-click-to-maximize is implemented on `no_8`; the new design options should live in the Ludvig blob rather than TS defaults in `designCustom.ts`; the `bricolage` preset family name needs verification against Google Fonts.

Full details, feature/functional diffs and keep/discard recommendations: [branch-summary-no5.md](notes/branch-summary-no5.md).

**Amendment (2026-12-04, `change.docs.postpolishsync.1`).** `origin/no5` is no longer an open branch under review. It merged as pull request #35 on 2026-12-03 (merge commit `861b9fa`), and this clone holds no `origin/no5` remote-tracking ref. The paragraphs above stay as the review record taken at `43b6e17`.

## Aggregation and emission engine

[Oujiji](../engine/oujiji/README.md) is the build-time discovery engine. It inventories features,
functions, commands, tokens, docs, spine/ludvig blobs and tests, then writes deterministic blobs
to `engine/oujiji/out/` and a change report against `engine/oujiji/baseline.json`. Its emitters
also derive `spine/`, `ludvig/`, fenced doc status regions and `engine/oujiji/spec.json` from the
authoring sources; run `bun run emit:check` to detect drift and
`bun run oujiji:emit -- --write --change <id>` to regenerate. Update the baseline only with
`bun run oujiji:accept`. `bun run test:validate` independently checks that every test is enabled,
assertive and deterministic, and that every outcome probe matches real production behavior.

## Project documents

[objective.md](objective.md) defines this pass, [questions.md](questions.md) indexes the recorded
answers, [issues.md](issues.md) tracks known defects, [todo.md](todo.md) tracks the launch gates,
and [changelog.csv](changelog.csv) is the dated change log. Product decisions remain in
[PLAN.md](PLAN.md) and visual canon in [DESIGN.md](DESIGN.md). The 0.4.0 release record is
[release/RELEASE-0.4.0.md](release/RELEASE-0.4.0.md) and the launch evidence map at
[release/RELEASE-MAP-0.4.0.md](release/RELEASE-MAP-0.4.0.md); the canvas-template review is
[notes/20261128_canvas-template-review.md](notes/20261128_canvas-template-review.md). The post-polish repair
record is [notes/20261204_post-polish-repair.md](notes/20261204_post-polish-repair.md); its evidence is
[release/smoke-after-polish.json](release/smoke-after-polish.json),
[release/kumo-video-after-polish.json](release/kumo-video-after-polish.json) and the recording
`release/kumo-session-after-polish.mp4`, which is named rather than linked because the link check reads text files only.
