# Swarm plan: Canvas + Knowledge Graph + security (2026-12-05)

Coordinator: Tinsel (main session). Workers edit only their owned files in
`C:\Users\gabri\topos-audit` on branch `swarm/canvas-security-kg`. No worker commits.
`Z:` repo and the other session's files are out of scope. Dependencies already
installed once by coordinator (`bun install`, 150 packages). Licence guardrails:
MIT code may be copied (`@xyflow/react`, `mermaid`, `@excalidraw/*`); n8n and
tldraw are patterns/shapes only, never copied code.

Refs: `C:\Users\gabri\canvas-research\INDEX.md`, `ADAPTATION.md`, `IMPROVEMENT-PROPOSALS.md`.

## Waves

- Wave 1 (now, 10 agents A1-A10): disjoint scopes, no shared write surface.
- Wave 2 (after W1 returns, ~10): integration on shared files (`Canvas.tsx`, `App.tsx`, CSS, `package.json`) by single owners.
- Wave 3 (~8): independent verification teams + full gates (read-only).

## Wave 1 tasks

| ID | Task | Owned files | Depends | Verify |
|---|---|---|---|---|
| A1 | Change contracts (canvas-rf, security, knowledge-graph, node-registry) + baseline gate snapshot | `runbook/changes/swarm-*.json` (new) | none | `bun run validate` parses; report baseline test counts |
| A2 | React Flow adapter `CanvasGraph <-> Node/Edge` (pure) + tests | `src/lib/canvasAdapter.ts`, `src/lib/canvasAdapter.test.ts` (new) | none | `bunx vitest run src/lib/canvasAdapter.test.ts` |
| A3 | Rust path scoping for `read_file`/`write_file` + unit tests | `src-tauri/src/lib.rs` only | none | `cargo test --lib` in src-tauri (or report if toolchain blocked) |
| A4 | Real CSP + least-privilege capabilities | `src-tauri/tauri.conf.json`, `src-tauri/capabilities/default.json` | none | `bun run build` still succeeds; JSON parses |
| A5 | Gate agent `file_read`/`file_write` behind explicit approval callback; default deny | `src/lib/tools.ts`, `src/lib/tools.test.ts` | none | `bunx vitest run src/lib/tools.test.ts` |
| A6 | Plugin script consent layer: source-visible describe + explicit confirm required before `script` executes | `src/lib/pluginActions.ts`, `src/lib/pluginActions.test.ts` | none | `bunx vitest run src/lib/pluginActions.test.ts` |
| A7 | Seeded deterministic force layout for brain graph (pure) + tests | `src/lib/brainLayout.ts`, `src/lib/brainLayout.test.ts` (new) | none | `bunx vitest run src/lib/brainLayout.test.ts` |
| A8 | ContextGraph: spin via ref (no per-frame setState), reduced-motion pause, keyboard-focusable nodes, legend | `src/ContextGraph.tsx`, its colocated test only | none | `bunx vitest run src/ContextGraph.test.tsx` (or create minimal test) |
| A9 | Delete superseded installers in `releases/` + unreferenced `src/assets/react.svg` | deletions only | none | `git status --short` shows only those deletions; byte totals reported |
| A10 | Fix `--text-faint` (and sand `--function`) contrast in authoring themes wash/roses/sand/sky to >=4.5:1 body | `design/theme.{wash,roses,sand,sky}.ludvig.json` only | none | recomputed ratios printed; emit step reported as follow-up (do not hand-edit `src/assets/design/`) |

## Wave 2 (planned, launch on W1 return)

B1 Canvas.tsx React Flow integration (single owner) · B2 App.tsx wiring (tab.close fix, plugin consent UI, scheduler UI) ·
B3 scheduler runner (tools.ts/Agent.tsx) · B4 App.css targets + token application · B5 package.json deadweight +
`@xyflow/react` dependency · B6 oujiji coverage widening · B7 Mermaid import module (new) · B8 Canvas output panel
(new component) · B9 brainLayout integration into ContextGraph · B10 docs sync + changelog entries.

## Wave 3 (planned)

C1-C8 independent verifiers: canvas, knowledge graph, security re-audit, a11y re-check, deadweight re-check,
test-count reconciliation, full gates (`test`, `validate`, `oujiji`, `emit:check`, `build`), audit-of-audit.

## Global rules for every worker

- Read `AGENTS.md` + `runbook/README.md` first. Contract-first; deterministic tests only (no network/clock/random in default tests).
- Touch ONLY owned files. Never hand-edit emitted files. Do not commit. Do not run `bun install`.
- Report: files changed, exact verify command + verbatim result, anything blocked/unverified.
