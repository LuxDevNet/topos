# Topos

Standalone plugin-ready agentic browser workbench. Rust (Tauri 2) host + React/TypeScript UI.

## Surfaces

- **Browser** — URL navigation with iframe webview and external-open fallback.
- **Search** — multi-provider search through the Rust backend: configured SearXNG (JSON API → HTML scrape), then DuckDuckGo HTML, then Bing HTML as a captcha-resistant backstop. Each result is tagged with the provider that answered. Public SearXNG instances often captcha-block or rate-limit, so the fallbacks keep default search working; point the instance selector at your own SearXNG for full SearXNG behavior.
- **Canvas** — infinite node canvas: pan by dragging the background, zoom with the wheel around the pointer, Fit/100% controls, and nodes spawn at the viewport center. Connect ports, edit code/query/prompt, run with per-node event log. Node kinds: input, search, code (JavaScript), note, llm, output.
- **Notes** — browser `localStorage` storage with markdown preview, tags, search with highlights, import/export to files.
- **Code** — open/edit/save text and code files via native dialogs.
- **Agent** — Perplexity-style research loop: tool calling, source citations, step timeline, related questions. Custom base URL / key / model / system prompt / max steps.

## Workspace

- **Full-bleed focus pane** — the browser card has no border or radius and the frame has no outer padding, so the page viewport reaches the window edges. Sidebars and the side panel are flush regions with hairline dividers; page content has no header strip and no card-in-card panels.
- **Resizable panels** — the left sidebar card and right side panel have drag separators; `ArrowLeft`/`ArrowRight` step the width and `Home` restores the default. Widths persist per side.
- **One omnibox** — the titlebar address bar is the main search input. The New Tab page shows the same omnibox styling with its own input, so clicking the home search bar keeps focus there instead of jumping to the titlebar; submitting it opens the search page. It starts empty on the home surface, shows the active query on the search surface, and selects its contents on focus. The provider is an inline borderless select, and typing suggests prior queries and known hosts. The `+` tab control (`Ctrl+T`) opens a new tab and focuses the titlebar omnibox.
- **Profile menu** — the top-right profile icon holds theme, whole-app opacity, provider, search layout and a link to the Design token editor.
- **Toolbars** — page-specific tools render in a sub-menu under the address bar (Code: open/save; Canvas: nodes/run/zoom/inspector/JSON; Notes: save/export/preview; Agent: new thread/settings/brain). The bottom bar is a frame layout row, not an overlay, so the left-ribbon toolbar toggle rises with it when it opens. History, Bookmarks, the search-layout pills and live status sit in that bar; the ribbon omits the home globe, search, history and bookmarks.
- **Settings** — a full Settings page with General (permission mode, accessibility, workspace links), Search (provider and layout), Appearance (themes and app opacity), Privacy & data (counts, clear history, reset bookmarks) and Advanced (grants, limits, motion).
- **Extensions** — registry modules, nodes, tools, commands and plugin menus with table and card views, filters, group-by group/type/permission, plugin permissions, grants and macros.
- **Code IDE** — the Code page is an IDE-style workspace: explorer with open editors and recent files, editor tabs, breadcrumbs, line-number gutter, minimap and a Ln/Col language status bar.
- **Research agent + Brain** — the Agent page is one research thread with sources, a collapsible research trail, related questions and a Brain rail. The Brain rail and Brain page manage remembered facts and context toggles for notes, canvas, history and bookmarks, with a local Obsidian-style 3D context graph (orbit, drag/pan, wheel zoom, full screen, fit, adjustable node size/link length/tension/link types). The Brain page adds an editable profile summary, top topics, memory cards, a timeline, contacts/objects summaries, pin/delete and memory-kind intake.
- **Saved history** — every search and opened result is stored with query, URL, host, provider, time and project. The History page groups by date, site, project or locally derived topic, filters, and can re-run saved searches. Topics never call a model.
- **Saved bookmarks** — the registry list and user stars share one persisted store, so bookmarks survive restart.
- **Search layouts** — Cards (default), Compact, Magazine, Split view, Reader, and the original Classic list as a backup. Selectable from the bottom toolbar, profile menu or Design; the choice persists. A search result opens in a background tab so the results stay in the center.
- **Nine themes** — deep teal, forest canopy, ink navy, plum dusk, ember hearth, washed teal, sand paper, sky daylight, dusty rose. `Ctrl+Shift+E` cycles.
- **Whole-app opacity** — one `--app-opacity` multiplier on `#root`; the Tauri window is transparent, so reducing it reveals the desktop instead of dimming selected panels only.
- **Real chrome** — Downloads is an empty state until a real download exists; Memory and the bottom bar read real notes, canvas, history, project and bookmark counts.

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
bun run check        # build + test + validate + oujiji
bun tauri build      # production installers
```

Installers land in `src-tauri/target/release/bundle/`:
- Windows x64: `nsis/topos_0.3.0_x64-setup.exe`
- Windows ARM64: `nsis/topos_0.3.0_arm64-setup.exe`
- Linux x64: `appimage/topos_0.3.0_amd64.AppImage` and `deb/topos_0.3.0_amd64.deb`

The `release` workflow builds Windows x64, Windows ARM64 and Linux x64 from a `v*` tag and
publishes the installers plus `SHA256SUMS.txt` on GitHub Releases. The 0.3.0 release is at
https://github.com/LuxDevNet/topos/releases/tag/v0.3.0. Local copies remain under `releases/`.

## Data

- Notes and settings: browser `localStorage` (web-store sync is a later option).
- Canvas graph: `localStorage` key `topos.graph`.
- SearXNG instance: `localStorage` key `topos.searx.instance` (default `https://searx.be`). If it is blocked, search automatically falls back to DuckDuckGo and Bing.
- Panel widths: `topos.panel.left.width` / `topos.panel.right.width`.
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
- `cd src-tauri && cargo test --lib` — Rust unit tests for the search-result parsers and URL decoders.
- Live search check (needs network): `cd src-tauri && cargo test --lib live_search -- --ignored --nocapture`

When the network is rate-limited, SearXNG and DuckDuckGo return captcha/anomaly pages and the chain lands on Bing — this is expected; the test still passes because real results are returned.

## Development runbook

Start at [AGENTS.md](../AGENTS.md) and [runbook/README.md](../runbook/README.md). The runbook is
tool-agnostic and machine-indexed by `runbook/registry.json`: 11 agents, 18 skills, 10 workflows and
13 contracts. Every contract carries an explicit definition of success with assertions and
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
[PLAN.md](PLAN.md) and visual canon in [DESIGN.md](DESIGN.md).
