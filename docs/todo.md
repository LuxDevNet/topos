# Todo

Pre-launch checklist. Each item is verifiable with an evidence command from
[objective.md](objective.md). Items are ordered by gate; do not start a later gate with an earlier
gate failing.

<!-- oujiji:begin status -->
- [x] Derive spine/ludvig/docs artifacts from authoring sources with Oujiji emitters.
<!-- oujiji:end status -->

## G0 — Authority

- [x] Enter through `AGENTS.md`; read `runbook/README.md` before touching code.
- [x] Publish 11 agents, 18 skills, 10 workflows and 15 contracts in `runbook/registry.json`.
- [x] Give every contract an explicit `success` block with assertions and evidence commands.

## G1 — Sources of truth

- [x] Create the five required docs referenced by `objective.md`.
- [x] Add thin `spine/spine.json` and `spine/spine.yaml` indexes over the existing registry.
- [x] Add thin `ludvig/ludvig.json`, `ludvig/layout.json` and `ludvig/themes/theme.json` indexes over the existing theme blobs.
- [x] Keep `PLAN.md` decisions D1–D8 and `Q1`–`Q8` answers unchanged.

## G2 — Deterministic coverage

- [x] Add deterministic tests for design tokens, ethos grants, graph storage, agent loop, tools, notes storage, menu ranking and UI surfaces.
- [x] Include `engine/**/*.test.ts` and `src/**/*.test.tsx` in `vitest.config.ts`.
- [x] Run Oujiji scanners under Vitest with fixed fixtures.
- [x] Add a test-validator with explicit outcome probes, quality checks and a mutation trap (ISS-011).
- [ ] Add Rust unit tests for Tauri command argument validation (ISS-007). Note title path sanitization is covered; the remaining commands are still open.
- [ ] Close remaining coverage-matrix gaps (ISS-008).

## G3 — Engine and gates

- [x] Implement Oujiji aggregation with no clock, network or randomness in outputs.
- [x] Add `validate`, `oujiji`, `oujiji:accept` and `check` scripts to `package.json`.
- [x] Run `bun run validate` with zero failing checks.
- [x] Run `bun run oujiji` and commit `engine/oujiji/out/` plus the baseline.
- [x] Run `bun run build` (frontend + engine typecheck) and `cd src-tauri && cargo test --lib` (4 passed, 1 ignored).
- [x] Derive spine, ludvig, fenced doc regions and the engine spec with `emit:check` / `--write` (ISS-009).

## Kumo — browser/UI testing pool

- [x] Publish `browser-pool-extension-contract`, `browser-ops`, `browser-pool` and `browser-session`.
- [ ] Complete read-only reference extraction and license matrix under `extensions/kumo/research/`. Evidence check (2026-12-04, `change.docs.postpolishsync.1`): `docs/release/kumo-0.4.0.json` (Kumo 0.1.0) does not mention reference extraction or a license matrix. `extensions/kumo/research/browser-control.md` carries a per-reference license table, but no run proves the extraction is complete. Missing: a completeness check and a license matrix that covers every reference.
- [ ] Implement zero-dependency core with crawl, scrape, `--ghost`/`--humanize` and both record modes. Evidence check (2026-12-04, `change.docs.postpolishsync.1`): `docs/release/kumo-0.4.0.json` records a passing crawl and scrape, `ghost` and `humanize` traces that do not drive the live DOM, and one record mode (`frames`, 12 frames, replay pass). Missing: the second record mode and proof of zero runtime dependencies.
- [ ] Expose CLI, agent tools, MCP server and Craw plugin adapter with shared stable ids. Evidence check (2026-12-04, `change.docs.postpolishsync.1`): `docs/release/kumo-0.4.0.json` reports doctor `craw` as `warn: no sibling craw checkout`, so the Craw adapter was not exercised, and it does not mention agent tools or an MCP server. Missing: evidence for the agent tools, the MCP server, the Craw adapter and the shared ids.
- [ ] Prove byte-identical fixture runs and a clean `npm pack --dry-run` with zero dependencies. Evidence check (2026-12-04, `change.docs.postpolishsync.1`): `docs/release/kumo-0.4.0.json` reports doctor `fixture` and `package` as `pass` but does not state that two fixture runs were byte-identical or how many dependencies the package has. Missing: both statements.

## Research — browser capability review

- [x] Review official feature posts and changelogs for 33 browsers across mainstream, alternative and niche reports.
- [x] Record concrete Topos shortfalls and owners in `research/browser-gap-analysis.md` and `issues.md` (ISS-012).

## G4 — Deferred (explicitly not this pass)

- [ ] Emit `design/features/` and `design/functions/` blobs from the Oujiji inventory.
- [ ] Single-path theme migration (ISS-004).
- [ ] Target OS/distribution decision and Chromium patch ownership from `PLAN.md`.
- [ ] Public audience and monetization decision.

## G5 �?" Release readiness 0.3.0

- [x] Close the five handoff bugs (B1�?"B5) with deterministic tests.
- [x] Keep `design/registry.ludvig.json` equal to the runtime mirror.
- [x] Resolve every spine surface, node, tool and command id in the design registry.
- [x] Add Windows ARM64 to the release workflow.
- [x] Tag `v0.3.0` locally from the final release commit.
- [x] Push the tag and publish the GitHub release.

## G6 - Repository layout

- [x] Move plans, decisions, questions, issues, changelog and notes under `docs/`.
- [x] Keep only `README.md`, `AGENTS.md` and build inputs at the repository root.
- [x] Update the engine, runbook, research links and spine sources to the `docs/` paths.

## Next — observed defects after 0.3.0

Source: `Z:\Vaults\luxdev\20261127_topos_todo.md`. Status: implemented on 2026-11-28 under
[`changes/change.browser.workspace.1.md`](changes/change.browser.workspace.1.md). The five defects
at the end of the list were fixed first; the browser engine moved from iframes to native child
webviews. Evidence: `bun run test` (286 tests), `bun run build`, `bun run validate` 40/0,
`bun run emit:check`, `cargo test --lib` 10 passed / 1 ignored.

- [x] Sites fail to load in the app and return "url refused to connect". Failed: youtube, https://www.geeksforgeeks.org/, https://support.microsoft.com. Loaded: wikipedia, https://animalfact.com/turtle/.
- [x] On webpages, the URL loads as a subheader under the header / frame. The URL should appear only in the search bar, always showing the full URL of the search result, website, or app page (`tops://page/sub-page`).
- [x] Clicking a link in search results should load the page in the current tab, and open a new tab only when the user uses a hotkey or another command.
- [x] Add the ability to multi-select tabs and add the selection to a group.
- [x] Group management controls need to be added to the context menu in addition to wherever they are now.
- [x] The option to add items to the canvas must actually add those items to the canvas.
- [x] Canvas nodes must match their label in both the UI and their effect. The LLM node must call an LLM and must accept a prompt, system prompt, soul, and similar inputs, all optional and variable-based.
- [x] The canvas UI must follow https://github.com/agnamo-labs/canvas-template for function, interactivity, and features. The engine must be created uniquely for Topos, and the design and styling must stay Topos-aligned.
- [x] Many searches return only a few results (for example, "amazon" returned 13 links).
- [x] Add an "AI summary" style result that always appears at the top of search results for queries longer than one word, and also appears on the right side of the window in a collapsible pane that pops out from the right edge.
- [x] There must be an option for adding new pages within the IDE.
- [x] The IDE must include Prettier formatting by default.
- [x] The Topos header (above the top of the search bar) must work as a drag surface for moving the app window around the screen, and for resizing and snapping the window to the frame.
- [x] The Design sub-page inside Settings needs to have all of its features and functions merged into the main Design page. There must be only one Design page.
- [x] Find in page counts matches in the page text and does not move to them. The count should stay, and the first match should scroll into view.
- [x] The downloads panel never records a file and stays on an empty state. Files opened through the desktop bridge should appear in that list.
- [x] Open tabs, the active page, and scroll position are dropped when the app closes. The workspace should restore on the next launch.
- [x] Back and forward follow one window history, not the tab you are in. Each tab should keep its own back and forward stack.
- [x] An added extension manifest is listed and does not run. A registered plugin should be able to perform its declared action.

## Rules

- Never mark an item done on a green typecheck alone; the definition of success requires all gates.
- Do not widen file scope without a change contract.
