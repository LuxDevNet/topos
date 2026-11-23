# Topos

Standalone plugin-ready agentic browser workbench. Rust (Tauri 2) host + React/TypeScript UI.

## Surfaces

- **Browser** — URL navigation with iframe webview and external-open fallback.
- **Search** — multi-provider search through the Rust backend: configured SearXNG (JSON API → HTML scrape), then DuckDuckGo HTML, then Bing HTML as a captcha-resistant backstop. Each result is tagged with the provider that answered. Public SearXNG instances often captcha-block or rate-limit, so the fallbacks keep default search working; point the instance selector at your own SearXNG for full SearXNG behavior.
- **Canvas** — node-based workflow editor. Drag nodes, connect ports, edit code/query/prompt, run with per-node event log. Node kinds: input, search, code (JavaScript), note, llm, output.
- **Notes** — browser `localStorage` storage with markdown preview, tags, search with highlights, import/export to files.
- **Code** — open/edit/save text and code files via native dialogs.
- **Agent** — Perplexity-style research loop: tool calling, source citations, step timeline, related questions. Custom base URL / key / model / system prompt / max steps.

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
- Windows x64: `nsis/topos_0.2.0_x64-setup.exe`
- Windows ARM64: `nsis/topos_0.2.0_arm64-setup.exe`
- Linux x64: `appimage/topos_0.2.0_amd64.AppImage` and `deb/topos_0.2.0_amd64.deb`

Release copies are kept in `releases/` and published on GitHub Releases. The `release` workflow
builds Windows x64 and Linux x64 from a `v*` tag; the Windows ARM64 installer is built on the ARM64
development host.

## Data

- Notes and settings: browser `localStorage` (web-store sync is a later option).
- Canvas graph: `localStorage` key `topos.graph`.
- SearXNG instance: `localStorage` key `topos.searx.instance` (default `https://searx.be`). If it is blocked, search automatically falls back to DuckDuckGo and Bing.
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

Start at [AGENTS.md](AGENTS.md) and [runbook/README.md](runbook/README.md). The runbook is
tool-agnostic and machine-indexed by `runbook/registry.json`: 11 agents, 18 skills, 10 workflows and
13 contracts. Every contract carries an explicit definition of success with assertions and
evidence commands. Read a source of truth before changing it; never edit it to make a test pass.

## Branch summaries

Read-only reviews of open remote branches, written up in [branch-summary-*.md](branch-summary-no5.md).

### origin/no5 — "Add widgets and refine search experience" (@43b6e17, vs merge base ba27fe6)

A design-system + feature pass on top of `no_8`:

- **Features:** draggable, resizable search-result widgets (persisted, tabbed, focus-highlighted) placed from the omnibox grammar ("display … in a widget", "updates on … from the market") or by the `place_widget` agent tool; a redesigned search page with host/snippet cards, a status line and a 60s per-(provider, instance, query) cache; Rust `web_search` now races two providers with short timeouts; chrome tokens (radii, elevations, scrims, bg patterns) move into `theme.chrome.json` with new saturation/opacity design knobs and a high-contrast theme; new font presets (`borders`, `bricolage`, `inter`, `system`, `serif`).
- **User preferences:** double-click-to-maximize is implemented on `no_8`; the new design options should live in the Ludvig blob rather than TS defaults in `designCustom.ts`; the `bricolage` preset family name needs verification against Google Fonts.

Full details, feature/functional diffs and keep/discard recommendations: [branch-summary-no5.md](branch-summary-no5.md).

## Aggregation and emission engine

[Oujiji](engine/oujiji/README.md) is the build-time discovery engine. It inventories features,
functions, commands, tokens, docs, spine/ludvig blobs and tests, then writes deterministic blobs
to `engine/oujiji/out/` and a change report against `engine/oujiji/baseline.json`. Its emitters
also derive `spine/`, `ludvig/`, fenced doc status regions and `engine/oujiji/spec.json` from the
authoring sources; run `npm run emit:check` to detect drift and
`npm run oujiji:emit -- --write --change <id>` to regenerate. Update the baseline only with
`bun run oujiji:accept`. `bun run test:validate` independently checks that every test is enabled,
assertive and deterministic, and that every outcome probe matches real production behavior.

## Project documents

[objective.md](objective.md) defines this pass, [questions.md](questions.md) indexes the recorded
answers, [issues.md](issues.md) tracks known defects, [todo.md](todo.md) tracks the launch gates,
and [changelog.csv](changelog.csv) is the dated change log. Product decisions remain in
[PLAN.md](PLAN.md) and visual canon in [DESIGN.md](DESIGN.md).
