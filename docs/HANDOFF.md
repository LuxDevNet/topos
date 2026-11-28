# HANDOFF - Topos 0.3.0

- **Date:** 2026-11-27
- **Product root:** `Z:\luxdev\dev\003 Tier Three Projects\topos`
- **Version / commit:** `0.3.0` / final release commit is the peeled target of annotated tag `v0.3.0` on top of base `fa13cc8`
- **Scope:** whole product - shell, search, history, bookmarks, agent, Brain, notes, canvas, code IDE, settings, extensions, docs, Ludvig, spine and release surfaces
- **Proposal source:** `<lux-pack>/pools/improve/skills/improve/examples/topos-2026-11-27.json`
- **Skill pack:** `<lux-pack>/pools/improve` (moved out of the product tree)
- **Improvement skill:** `improve` - evidence-first product review; 5 features, 5 customizations, 5 bug fixes; validated proposal plus handoff.

## Current state

Topos is a Tauri 2 (Rust) + React/TypeScript browser workbench. The 0.3.0 release candidate contains:

- full-bleed frame; sidebars and side panel are flush frame regions with hairline dividers
- persisted resizable left/right panels
- titlebar `+` new tab; active-tab auto-scroll
- single omnibox with inline provider, suggestions and a home page input that keeps focus on the home page
- search results with Cards, Compact, Magazine, Split, Reader and Classic layouts; results open in background `ext:` tabs
- saved history with date/site/project/local-topic grouping, filter, re-run and project links
- one persisted bookmark store seeded from the registry
- profile menu for theme, opacity, provider and layout; Design page for tokens
- nine themes and whole-app opacity
- Code IDE (explorer, tabs, breadcrumbs, line numbers, minimap, status bar)
- Agent research thread with sources, research trail, related questions and a Brain rail
- Brain page with profile summary, top topics, memory cards, timeline, contacts/objects summaries, context toggles and a 3D graph with orbit/pan/zoom/full-screen/fit and adjustable node size, link length, link tension, labels and link types
- full Settings page with General, Search, Appearance, Privacy & data and Advanced
- Extensions page with Modules/Nodes/Tools/Commands/Menus, table/card views, filters and group-by group/type/permission
- infinite Canvas with pan/zoom/fit/reset, viewport-centered node creation, collapsible inspector and separate Graph/Node JSON
- page-specific tools in a shell sub-menu under the address bar
- bottom bar as a layout row; explicit click opens it, hover does not reflow the workspace

## Completed in 0.3.0

### Handoff bug fixes

- **B1 - bottom bar hover reflow.** Removed `:hover` and `:focus-within` from the height rule; added an explicit expand/collapse control. Regression tests: `test.bottombar.hover-no-reflow`, `test.bottombar.explicit-open`.
- **B2 - Canvas graph/node JSON.** The inspector now has separate `Graph JSON` and `Node JSON` tabs; selecting a node no longer replaces the graph payload. Regression test: `test.canvas.json-modes`.
- **B3 - Canvas id collisions.** Node and edge ids use `crypto.randomUUID()` with a monotonic fallback. Regression test: `test.canvas.unique-ids`.
- **B4 - history topic renames.** Topic ids are anchored to the cluster's earliest entry and retain the old keyword key only for migration. Regression test: `test.history.topic.stable`.
- **B5 - search cache freshness.** The in-memory cache now expires after 60 seconds and invalidates by provider/instance on retry or provider change. Regression tests: `test.search.cache.ttl`, `test.search.cache.invalidation`.

### Structure and release

- Added the handoff at `docs/HANDOFF.md`; the plans, decisions, questions, issues, changelog and notes now live under `docs/`, with only `README.md`, `AGENTS.md` and build inputs left at the repository root. This is a post-release structural commit; the app release remains `v0.3.0`.
- Removed the untracked duplicate `skill-packs/` tree from the working tree; the portable `improve` pack now lives in `lux-pack/pools/improve`.
- Synced the four missing bookmark icons into `design/registry.ludvig.json`; the design registry and runtime mirror are now deep-equal.
- Added a spine id resolution test: every surface, node, tool and command in `spine/spine.json` resolves in the design registry.
- Added the Rust `tests::sanitizes_note_titles` test and removed the `data_dir` parent `unwrap`.
- Added a `windows-arm64` matrix entry with `aarch64-pc-windows-msvc` to `.github/workflows/release.yml`; installer upload paths now cover cross-target bundle output.
- Rebuilt the Windows ARM64 NSIS and MSI installers from the 0.3.0 application source and archived them under `releases/` with `SHA256SUMS.txt`; the later traceability commit changed tests and documentation only.

## The 15 outcomes

### 5 new features (proposed, not implemented)

1. **F1 - Dual-pane workspace.** Draggable center split with independent surfaces and persisted state.
2. **F2 - Research notebooks.** Turn an agent answer or result set into a cited note tied to a project.
3. **F3 - Universal local search.** One grouped local search across notes, history, bookmarks, canvas nodes, memories and projects.
4. **F4 - Session restore and tab groups.** Persist tabs, active surface, split and scroll state; save named tab groups.
5. **F5 - Offline snapshots and reader mode.** Capture a result's title, host, URL, text and timestamp; read it offline.

### 5 customizations (proposed, not implemented)

1. **C1 - Workspace layout presets.** Named Browse/Research/Code/Review layouts controlling panel visibility, dock, pinned bottom bar and peek actions.
2. **C2 - Keyboard shortcut remapping.** Rebind commands over the registry with conflict detection and reset.
3. **C3 - Per-surface density and typography.** Independent scale/font controls for IDE, History, Search and Brain.
4. **C4 - Brain graph presets.** Named graph appearances for node size, link length, tension, labels and link types.
5. **C5 - Search behavior and result metadata.** Per-layout metadata visibility and open-target choice.

### 5 bug fixes (closed)

1. **B1 - bottom bar hover reflow.** Closed. `src/App.css`, `src/App.tsx`, `src/shell.test.tsx`.
2. **B2 - Canvas Graph JSON showed node JSON.** Closed. `src/modules/Canvas.tsx`, `src/ui.test.tsx`.
3. **B3 - Canvas node/edge id collisions.** Closed. `src/modules/Canvas.tsx`, `src/ui.test.tsx`.
4. **B4 - history topic renames were fragile.** Closed. `src/lib/history.ts`, `src/lib/history.test.ts`.
5. **B5 - search cache had no freshness policy.** Closed. `src/lib/searchCache.ts`, `src/lib/searchCache.test.ts`.

## Verification

| Command | Result |
|---|---|
| `bun run check` | build, 226 tests, 226/226 enabled and 8/8 probes (218 unlinked), validate 40/0, oujiji pass, emit 0 drift |
| `bun run test` | 30 files, 226 passed |
| `bun run test:validate` | 226/226 enabled, 0 invalid, 8/8 probes, 218 unlinked tests |
| `bun run validate` | 40 pass / 0 warn / 0 fail |
| `bun run oujiji` | 440 functions, 76 features, 236 tests, 802 changes, 289 untested, 12 planned |
| `bun run emit:check` | 0 drift, 9 derived files |
| `cd src-tauri && cargo test --lib` | 5 passed, 0 failed, 1 ignored |
| `bun tauri build` | Windows ARM64 NSIS + MSI built |
| GitHub Actions `release` | windows-x64, windows-arm64, linux-x64 and publish all succeeded; all six published assets verified |
| `node scripts/release-smoke.mjs` / `--check` | report at `docs/release/smoke-0.3.0.json`: 9/9 ribbon surfaces, three rapid Canvas adds with unique ids, zero raw console errors; hover 28 -> 28, explicit open 28 -> 192; graph/node JSON; history; mocked Tauri search result |

## Release artifacts

Published at https://github.com/LuxDevNet/topos/releases/tag/v0.3.0. The CI release job built all three platforms:

- Windows x64: `topos_0.3.0_x64-setup.exe` (2,063,203 bytes) and `topos_0.3.0_x64_en-US.msi` (2,936,832 bytes)
- Windows ARM64: `topos_0.3.0_arm64-setup.exe` (1,861,766 bytes) and `topos_0.3.0_arm64_en-US.msi` (2,830,336 bytes)
- Linux x64: `topos_0.3.0_amd64.AppImage` (83,925,496 bytes) and `topos_0.3.0_amd64.deb` (3,367,396 bytes)
- `SHA256SUMS.txt` covers all six assets; all downloaded assets verified against it.

The local `releases/` folder retains the pre-publication ARM64 build:
`topos_0.3.0_arm64-setup.exe` (1,849,788 bytes) and `topos_0.3.0_arm64_en-US.msi` (2,813,952 bytes). The CI assets above are authoritative.

## Open boundaries

- F1-F5 and C1-C5 are proposals only. They are not part of the 0.3.0 release.
- 289 coverage-matrix rows remain untested and 12 are planned; ISS-008 stays open.
- Rust command tests cover `tests::sanitizes_note_titles` only; the remaining Tauri commands still need argument-validation tests (ISS-007).
- The release workflow executed successfully for Windows x64, Windows ARM64, Linux x64 and publish; all six published assets verified against `SHA256SUMS.txt`.
- Installers are unsigned and may trigger SmartScreen.
- Content-level Borders cards were not restored; the flat frame remains the current design decision.
- Topos is not browser-grade; the engine and capability gaps remain tracked as ISS-012.
- The `v0.3.0` tag and `main` are pushed; the GitHub release is published at https://github.com/LuxDevNet/topos/releases/tag/v0.3.0.

## Next safe step

Take F4 (session restore) as the first post-release feature because it is small, user-visible and independent of the browser-engine decision.

## Compact state

Topos 0.3.0 is a Tauri 2 + React browser workbench with a full-bleed frame, resizable panels, a single omnibox/home input, background result tabs, saved history/bookmarks, an IDE, a research Agent with a Brain rail/page (3D graph, memory cards, timeline, profile), full Settings and Extensions pages, and an infinite Canvas with separate Graph/Node JSON. The five handoff bugs are fixed and regression-tested. The design registry and runtime mirror are equal; every spine id resolves. Gates: 226 tests, 226/226 enabled and 8/8 probes (218 unlinked), validate 40/0, oujiji pass, emit 0 drift, Rust 5 passed/1 ignored, all-platform release published and checksums verified, reproducible headless smoke report clean. The improve pack now lives in `lux-pack/pools/improve`. Next safe step: implement F4 session restore.
