# Objective

Topos is a pre-launch agentic browser workbench. This document is the authority for the current
refinement pass; it does not replace `PLAN.md` (product decisions D1–D8) or `DESIGN.md` (visual
and interaction canon).

## Scope of this pass

1. **Agentic development runbook.** A tool-agnostic, machine-indexable set of agents, skills,
   workflows and contracts under `runbook/`, indexed by `runbook/registry.json` and entered
   through `AGENTS.md`.
2. **Document, spine and ludvig validation.** Every required document exists, parses, and
   cross-references real ids. Thin canonical indexes under `spine/` and `ludvig/` point at the
   existing authoring blobs; they do not duplicate them.
3. **Deterministic coverage.** Every shippable feature and function has at least one
   deterministic test, and every test has a stable id that can be traced back to a definition
   of success in the docs, spine or ludvig. An independent test validator executes explicit
   outcome probes and checks that every test is enabled, assertive and deterministic.
4. **Oujiji aggregation and emission engine.** A build-time scanner under `engine/oujiji/` that
   inventories features, functions, commands, tokens, docs, blobs and tests, emits stable,
   agent-readable blobs plus a change report against a committed baseline, and derives the spine,
   ludvig, fenced doc status regions and its own spec from authoring sources.

## Non-goals

- No network, clock, random value or test-order dependence in default tests.
- No duplication of large registry/theme blobs into the thin indexes.
- No rewriting of hand-authored prose or authoring blobs by Oujiji; emitted files are derived from them and are never hand-edited.
- No claim that any prototype is browser-grade until the open items in `PLAN.md` are verified.

## Definition of success

Definition of success: the repository passes `bun run test`, `bun run validate`, `bun run build`,
`cd src-tauri && cargo test --lib`, `bun run oujiji`, `bun run emit:check` and
`bun run test:validate` with zero failing checks.
Definition of success: `engine/oujiji/out/` and every emitted file are byte-identical across two runs
on an unchanged tree; deleting a derived file makes `emit:check` fail with its exact path.
Definition of success: every id cited by `runbook/registry.json` resolves to a real file and every
relative markdown link in the required docs resolves.
Definition of success: every exported function and registry-declared feature appears in
`engine/oujiji/out/test-matrix.json`, with uncovered rows listed as explicit gaps rather than
silently omitted.

## Evidence commands

```sh
bun install
bun run test
bun run validate
bun run build
bun run oujiji
bun run emit:check
bun run test:validate
bun run oujiji:emit -- --write --change change.derived.artifacts.1
cd src-tauri && cargo test --lib
```

## Sources of truth

- `README.md` — shipped surfaces and commands.
- `PLAN.md` — product thesis and decisions D1–D8.
- `DESIGN.md` — visual and interaction canon.
- `Q1_*.md` … `Q8_*.md` — recorded answers to the eight scoping questions.
- `design/registry.ludvig.json` and `src/assets/design/registry.json` — spine.
- `design/theme*.ludvig.json` and `src/assets/design/theme.*.json` — ludvig tokens.
- `AGENTS.md` and `runbook/` — development process.

Never edit a source of truth to make a test pass. When a test and a source of truth disagree, open
a change contract and resolve the disagreement explicitly.
