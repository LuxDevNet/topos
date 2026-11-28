# Topos

Standalone plugin-ready agentic browser workbench. Rust (Tauri 2) host + React/TypeScript UI.

## Start here

- [docs/README.md](docs/README.md) - product, workspace, data and testing docs
- [docs/release/RELEASE-0.4.0.md](docs/release/RELEASE-0.4.0.md) - 0.4.0 release record
- [docs/HANDOFF.md](docs/HANDOFF.md) - 0.3.0 release handoff
- [AGENTS.md](AGENTS.md) - agent entry rules
- [runbook/README.md](runbook/README.md) - operating manual and contracts
- [docs/PLAN.md](docs/PLAN.md), [docs/DESIGN.md](docs/DESIGN.md) - product decisions and visual canon

## Build

```bash
bun install
bun run dev          # Vite frontend dev server
bun tauri dev        # full desktop app with hot reload
bun run check        # build + tests + validation + emitted-artifact drift
bun tauri build      # production installers
```

Bun is the package manager and script runner. Vite is the frontend dev server and
bundler that Tauri calls; `bun run dev` and `bun run build` execute Vite. There is
no npm install path and no second package manager in this repo.

## Layout

- `src/` - React/TypeScript application
- `src-tauri/` - Rust host, commands and packaging
- `engine/oujiji/` - deterministic discovery and emission engine
- `docs/` - plans, decisions, questions, issues, changelog, notes, handoff and release evidence
- `runbook/` - agents, skills, workflows, contracts and the machine index
- `design/`, `spine/`, `ludvig/` - sources of truth for the product and visual system
- `releases/` - archived installers and checksums
