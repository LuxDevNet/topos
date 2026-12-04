# Topos Runbook

Tool-agnostic, machine-indexable operating manual for developing the Topos browser app. Any coding platform or agent can read these files and produce the same result: contract-first work, deterministic tests, explicit success criteria, and an independent final verdict.

Entry point: [`../AGENTS.md`](../AGENTS.md). Machine index: [`registry.json`](registry.json).

## Scope and authority

Sources of truth, in order:

1. **Spine** — `design/registry.ludvig.json` (with runtime mirror `src/assets/design/registry.json`) and the thin canonical index `spine/spine.yaml` / `spine/spine.json`; the `design/features/` and `design/functions/` blobs are emitted by Oujiji when generation is authorized.
2. **Docs** - root `README.md` is the entry point; `docs/README.md` is the full index; `docs/PLAN.md` (decisions D1-D8), `docs/DESIGN.md`, `docs/objective.md`, `docs/Q1_self-editing_sandbox.md`-`docs/Q8_first_audience_me.md`, `docs/issues.md`, `docs/todo.md`, `docs/questions.md`, and `docs/changelog.csv`.
3. **Ludvig** — `design/theme.*.ludvig.json`, the thin canonical index under `ludvig/`, `src/lib/design.ts`, `src/lib/designCustom.ts`, and `src/assets/design/theme.*.json`.

Registry entries and plugin manifests declare intent only. Runtime authority comes from Ethos grants in `src/lib/ethos.ts`. Greek names are filesystem/internal aliases; visible chrome uses stable English ids such as `module.browser`, `workspace.canvas`, `service.agent_host`, `service.policy`, and `registry.tools`.

## Directory layout

```
/topos
  AGENTS.md                 root entry point and non-negotiable rules
  /runbook
    README.md               this master index
    registry.json           deterministic index of every artifact
    /agents                 11 agent definitions (role, procedure, handoff)
    /skills                 18 reusable deterministic procedures
    /workflows              10 multi-agent stage/gate definitions
    /contracts              15 contracts: 13 required shapes and 2 umbrella feature contracts
    /changes                change contract instances as JSON files; bun run validate parses them (runbook.changes.parse)
  /docs                     plans, decisions, questions, issues, changelog, notes and handoff
  /design                   spine and Ludvig sources of truth
  /src/lib, /src/modules     TypeScript implementation and tests
  /src-tauri/src             Rust host and IPC commands
  /engine/oujiji            deterministic aggregation + emission engine (out/ blobs, emitters, spec)
```

## The four-phase loop

| Phase | Question | Typical agents | Typical skills | Exit gate |
|---|---|---|---|---|
| Discover | What exists and what is the source of truth? | orchestrator, feature-architect | repo-survey, oujiji-scan | Paths and stable ids confirmed |
| Specify | What exactly will change and how is success measured? | feature-architect, orchestrator | contract-first-feature, definition-of-success, coverage-matrix | Contract with `id`, `title`, `source`, `status`, `owner`, `tests`, `success` |
| Implement | Who changes which files, deterministically? | spine-guardian, ludvig-designer, tauri-bridge, docs-scribe, oujiji-engineer, test-engineer | spine-generation, ludvig-generation, docs-generation, deterministic-tests, test-generation, performance-budget | Owner scope respected; tests green |
| Verify | Does the frozen change set still satisfy every assertion? | release-critic | spine-validation, docs-sync, ludvig-token-audit, tauri-command-audit, deterministic-tests | Independent `pass` with verbatim evidence |

Never skip a phase. Never edit a source of truth to make a test pass. Run `bun run test`, `bun run validate`, `bun run oujiji`, and `bun run emit:check` before declaring work done; add `bun run build` and `cd src-tauri && cargo test --lib` when the change touches types, build inputs, or Rust. Derived files (spine/ludvig indexes, engine spec, fenced doc regions) are regenerated with `bun run oujiji:emit -- --write --change <id>` and are never hand-edited.

## How the pieces fit

- **Contracts** are the nouns: stable, validated shapes (`feature`, `test`, `success`, `docs`, `spine`, `ludvig`, `token`, `agent`, `workflow`, `change`). Every task opens a `change-contract` and links the other contracts it must satisfy. Change contract instances are JSON files in `runbook/changes/`; `bun run validate` parses them under `runbook.changes.parse`.
- **Skills** are the verbs: small, repeatable procedures with Goal / Steps / Checks. They do not own files; they describe how work is performed and verified.
- **Agents** are the owners: each has one path set, a numbered Procedure, a Definition of done, and a Handoff. Agents invoke skills and must satisfy contracts.
- **Workflows** are the sequence: ordered stages, gates, rollback, and success criteria. They assign agents and skills to the four phases.

Example chain: `feature-to-launch` → `orchestrator` opens a `change-contract` → `feature-architect` writes a `feature-contract` via `contract-first-feature` → `test-engineer` applies `test-generation` and `deterministic-tests` → `spine-guardian` runs `spine-validation` → `docs-scribe` runs `docs-sync` → `release-critic` issues the verdict.

## Adding a new artifact

1. Decide the kind: agent (new owner/path set), skill (new reusable procedure), workflow (new stage sequence), or contract (new required shape).
2. Pick a stable dotted `id` following the regex in `runbook/contracts/agent-interface-contract.md` or `workflow-contract.md`; never use a timestamp.
3. Write the file in the correct directory with the required frontmatter and body sections. Use relative links to existing files only.
4. Add an alphabetically sorted entry with `id`, `file`, `description` (plus `skills`/`contracts` for agents) to `registry.json`. Keep 2-space indent and a trailing newline.
5. Add the file to the Table of Contents below and update any workflow or agent that invokes it.
6. Prove discovery: `registry.json` parses, every `file` exists, every agent link resolves to an existing skill/contract id, and `bun run validate` passes.

## Table of contents

### Entry point
- [`AGENTS.md`](../AGENTS.md) — root rules and discovery map.
- [`runbook/README.md`](README.md) — this index.
- [`runbook/registry.json`](registry.json) — deterministic machine index.

### Agents (11)
- [`orchestrator`](agents/orchestrator.md) — routes tasks and enforces gates.
- [`feature-architect`](agents/feature-architect.md) — requests to feature contracts.
- [`spine-guardian`](agents/spine-guardian.md) — spine and cross-references.
- [`ludvig-designer`](agents/ludvig-designer.md) — themes, layout, tokens.
- [`test-engineer`](agents/test-engineer.md) — deterministic tests and coverage.
- [`test-ops`](agents/test-ops.md) — test validator, outcome probes and quality gates.
- [`browser-ops`](agents/browser-ops.md) — Kumo browser/UI testing pool and crawling surface.
- [`oujiji-engineer`](agents/oujiji-engineer.md) — engine/oujiji generation engine.
- [`tauri-bridge`](agents/tauri-bridge.md) — Rust IPC commands and safety.
- [`docs-scribe`](agents/docs-scribe.md) — docs accuracy and sync.
- [`release-critic`](agents/release-critic.md) — independent final verification.

### Skills (18)
- [`repo-survey`](skills/repo-survey.md) · [`spine-validation`](skills/spine-validation.md) · [`docs-sync`](skills/docs-sync.md) · [`ludvig-token-audit`](skills/ludvig-token-audit.md) · [`contract-first-feature`](skills/contract-first-feature.md)
- [`definition-of-success`](skills/definition-of-success.md) · [`deterministic-tests`](skills/deterministic-tests.md) · [`coverage-matrix`](skills/coverage-matrix.md) · [`oujiji-scan`](skills/oujiji-scan.md) · [`test-generation`](skills/test-generation.md)
- [`test-validation`](skills/test-validation.md) · [`browser-pool`](skills/browser-pool.md) · [`emitter-driven-derivation`](skills/emitter-driven-derivation.md)
- [`docs-generation`](skills/docs-generation.md) · [`spine-generation`](skills/spine-generation.md) · [`ludvig-generation`](skills/ludvig-generation.md) · [`tauri-command-audit`](skills/tauri-command-audit.md) · [`performance-budget`](skills/performance-budget.md)

### Workflows (10)
- [`feature-to-launch`](workflows/feature-to-launch.md) — feature request to verified launch.
- [`doc-spine-drift`](workflows/doc-spine-drift.md) — repair doc/spine mismatches.
- [`coverage-gap-closure`](workflows/coverage-gap-closure.md) — close untested requirements.
- [`test-quality-gate`](workflows/test-quality-gate.md) — validate tests and outcome probes.
- [`derived-artifact-drift`](workflows/derived-artifact-drift.md) — regenerate emitted files safely.
- [`browser-session`](workflows/browser-session.md) — Kumo browser pool session lifecycle.
- [`token-change`](workflows/token-change.md) — harmonious Ludvig token changes.
- [`bug-triage`](workflows/bug-triage.md) — reproduce, contract, fix, verify.
- [`release-verification`](workflows/release-verification.md) — independent pre-release check.
- [`engine-extraction`](workflows/engine-extraction.md) — deterministic generation via engine/oujiji.

### Contracts (15)
- Umbrella feature contracts: [`feature.polish.window.finished`](contracts/feature.polish.window.finished.md) — the 8-wave polish plan. · [`feature.postpolish.repair`](contracts/feature.postpolish.repair.md) — the post-polish repair batch.
- Required shapes: [`feature-contract`](contracts/feature-contract.md) · [`test-contract`](contracts/test-contract.md) · [`definition-of-success-contract`](contracts/definition-of-success-contract.md) · [`docs-contract`](contracts/docs-contract.md) · [`spine-contract`](contracts/spine-contract.md)
- [`ludvig-contract`](contracts/ludvig-contract.md) · [`token-contract`](contracts/token-contract.md) · [`agent-interface-contract`](contracts/agent-interface-contract.md) · [`workflow-contract`](contracts/workflow-contract.md) · [`change-contract`](contracts/change-contract.md)
- [`derived-artifacts-contract`](contracts/derived-artifacts-contract.md) · [`test-validation-contract`](contracts/test-validation-contract.md) · [`browser-pool-extension-contract`](contracts/browser-pool-extension-contract.md)
