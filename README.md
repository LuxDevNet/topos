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

Android (Tauri 2, sideload APK). Requires JDK 17, the Android SDK, and NDK 29.
`minSdk` is 24 and `targetSdk` is 37. Menus, the tray, and child webviews stay
on the desktop host; on Android the shell launches and web tabs use an iframe
plus the system browser. The generated Gradle `buildSrc` is Groovy so the
project resolves the Android and Kotlin plugins from Google Maven and Maven
Central. A debug build is signed with the local Android debug keystore, which
is not committed.

```bash
bun tauri android init
bun tauri android build --debug --apk --target aarch64 --target x86_64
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
