# Topos

Standalone plugin-ready agentic browser workbench. Rust (Tauri 2) host + React/TypeScript UI.

## Surfaces

- **Browser** — URL navigation with iframe webview and external-open fallback.
- **Search** — SearXNG search through the Rust backend (JSON API with HTML scrape fallback).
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
bun run test         # vitest unit tests
bun run build        # typecheck + frontend build
bun tauri build      # production installers
```

Installers land in `src-tauri/target/release/bundle/`:
- NSIS single-file: `nsis/topos_0.1.0_arm64-setup.exe`
- MSI: `msi/topos_0.1.0_arm64_en-US.msi`

Release copies are kept in `releases/`.

## Data

- Notes and settings: browser `localStorage` (web-store sync is a later option).
- Canvas graph: `localStorage` key `topos.graph`.
- SearXNG instance: `localStorage` key `topos.searx.instance` (default `https://searx.be`).
- Agent settings: `localStorage` key `topos.agent`.

Secrets (API keys) stay in the webview config; the Rust backend proxies LLM calls to avoid CORS. Never put keys in prompts.

## Tests

12 unit tests cover canvas execution, browser-storage notes, and the tool registry.
