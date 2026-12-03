# AGENTS.md — Topos agent entry point

Topos is a Rust (Tauri 2) + React/TypeScript agentic browser workbench. This file is the only root-level agent instruction. The full operating manual is **[runbook/README.md](runbook/README.md)**; read it before touching code.

## Non-negotiable rules

1. **Contract first.** No implementation before the matching contract in `runbook/contracts/` exists and is referenced by the task. Every change opens a `change-contract`.
2. **Deterministic tests.** Every behavior change ships a Vitest test under `src/**/*.test.ts(x)` or `engine/**/*.test.ts` (or a Rust `#[test]` in `src-tauri/src/lib.rs`). No network, clock, random value, or order dependence in default tests.
3. **Definition of success is explicit.** Every task states its `success` block (assertions + evidence commands) before work starts and is not done until that block is demonstrated.
4. **Spine, docs, and Ludvig are sources of truth.** `design/registry.ludvig.json`, `spine/`, `ludvig/`, `README.md`, `docs/PLAN.md`, `docs/DESIGN.md`, `docs/objective.md`, `docs/Q*.md`, `design/theme.*.ludvig.json`, and `src/assets/design/` win over code comments, chat history, and assumptions. Registry entries declare intent; Ethos grants (`src/lib/ethos.ts`) confer authority.
5. **Gates before done.** Run `bun run test`, `bun run validate`, `bun run oujiji`, and `bun run emit:check` (plus `bun run build` and `cd src-tauri && cargo test --lib` when applicable). A green typecheck alone is not done. Never hand-edit emitted files; change the authoring source and run `bun run oujiji:emit -- --write --change <id>`.

## Discovery

- Machine index: `runbook/registry.json` — deterministic, sorted, versioned, no timestamps.
- Agents: `runbook/agents/*.md` — role, inputs/outputs, numbered procedure, definition of done, handoff.
- Skills: `runbook/skills/*.md` — reusable deterministic procedures (Goal / Steps / Checks).
- Workflows: `runbook/workflows/*.md` — ordered stages with gates, rollback, and success criteria.
- Contracts: `runbook/contracts/*.md` — required JSON shapes, field tables, invariants, validation rules.

## Path ownership

Read `src/`, `src-tauri/`, `design/`, `src/assets/design/`, and root docs freely. Change them only under an approved contract through the owning agent: `spine-guardian`, `ludvig-designer`, `oujiji-engineer`, `tauri-bridge`, `docs-scribe`, or `test-engineer`. `orchestrator` routes work; `release-critic` verifies independently and never authors the work it reviews.

## Loop

discover → specify → implement → verify. Never skip a phase, never widen file scope without a contract change, and never edit a source of truth to make a test pass.
