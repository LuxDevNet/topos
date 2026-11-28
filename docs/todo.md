# Todo

Pre-launch checklist. Each item is verifiable with an evidence command from
[objective.md](objective.md). Items are ordered by gate; do not start a later gate with an earlier
gate failing.

<!-- oujiji:begin status -->
- [x] Derive spine/ludvig/docs artifacts from authoring sources with Oujiji emitters.
<!-- oujiji:end status -->

## G0 — Authority

- [x] Enter through `AGENTS.md`; read `runbook/README.md` before touching code.
- [x] Publish 11 agents, 18 skills, 10 workflows and 13 contracts in `runbook/registry.json`.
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
- [ ] Complete read-only reference extraction and license matrix under `extensions/kumo/research/`.
- [ ] Implement zero-dependency core with crawl, scrape, `--ghost`/`--humanize` and both record modes.
- [ ] Expose CLI, agent tools, MCP server and Craw plugin adapter with shared stable ids.
- [ ] Prove byte-identical fixture runs and a clean `npm pack --dry-run` with zero dependencies.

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

## Rules

- Never mark an item done on a green typecheck alone; the definition of success requires all gates.
- Do not widen file scope without a change contract.
