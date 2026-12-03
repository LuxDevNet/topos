---
name: repo-survey
description: Inventories repository paths and ownership before any change.
inputs:
  - task request
  - repository root
outputs:
  - path inventory
  - ownership map
verification: Read-only; every listed path exists in the working tree.
---

# Skill: Repo Survey

## Goal
Establish a factual map of the current Topos repository before any contract or code is written, so agents never reference paths or ids that do not exist.

## Steps
1. Read root truths: `docs/README.md`, `docs/PLAN.md`, `docs/DESIGN.md`, `docs/Q1_self-editing_sandbox.md`–`docs/Q8_first_audience_me.md`, `package.json`, `vitest.config.ts`.
2. Inventory UI: `src/App.tsx`, `src/modules/*.tsx`, `src/lib/*.ts`, `src/assets/design/*`.
3. Inventory design/spine: `design/registry.ludvig.json`, `design/theme.*.ludvig.json`, `design/preview.html`, `design/fonts/`; reference samples live in `research/design-reference/`, not under `design/`.
4. Inventory host and engine: `src-tauri/src/lib.rs`, `src-tauri/src/main.rs`, `engine/oujiji/` when present.
5. Inventory runbook: `runbook/registry.json`, `runbook/agents/`, `runbook/skills/`, `runbook/workflows/`, `runbook/contracts/`.
6. Build an ownership map: spine → spine-guardian, Ludvig → ludvig-designer, tests → test-engineer, engine → oujiji-engineer, Rust → tauri-bridge, docs → docs-scribe, coordination → orchestrator, verification → release-critic.
7. Record existing stable ids actually found (`workspace.canvas`, `service.agent_host`, `web_search`, `search.searxng`, `topos.graph`) and mark any request-only id as new.

## Checks
- No file was written; only reads and directory listings.
- Every referenced path resolves; report missing optional paths (`engine/`, `ludvig/`, changelog/todo/issues/objective docs) as absent, not assumed.
- Sources of truth are listed ahead of implementation files.
