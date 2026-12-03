# Oujiji

Oujiji is Topos's programmatic discovery engine. It reads the repository as data and emits
deterministic, agent-readable blobs describing features, functions, commands, design tokens,
documentation, spine/ludvig blobs, tests and the gaps between them.

Aggregation reads the tree into `out/*`. Emission derives repository files from the
authoring sources; emitted files are never hand-edited and drift fails the build.

## Run

```sh
bun run oujiji            # scan + write engine/oujiji/out/*
bun run oujiji:accept     # also refresh engine/oujiji/baseline.json
bun run oujiji:emit       # check derived files (default, CI gate)
bun run oujiji:emit --write --change change.derived.artifacts.1
bun run validate          # doc/spine/ludvig validation only
bun run check             # typecheck + tests + validation + oujiji + emit check
```

`--root <dir>` can be passed to either CLI to operate on another checkout.

## Derived artifacts

| Emitter | Inputs (authoring) | Outputs (derived) |
| --- | --- | --- |
| `spine` | `design/registry.ludvig.json` | `spine/spine.json`, `spine/spine.yaml` |
| `ludvig` | theme blobs + registry shell | `ludvig/ludvig.json`, `ludvig/layout.json`, `ludvig/themes/theme.json` |
| `docs` | `docs/issues.md`, `docs/todo.md`, `docs/changelog.csv` | fenced `status` regions + append-only changelog row |
| `engine` | engine sources + `config.json` | `engine/oujiji/spec.json` (self-description) |

`--check` prints a deterministic plan and exits non-zero when any derived file differs from
its expected bytes. `--write` refuses to run without an approved `change.*` id (see
`runbook/contracts/derived-artifacts-contract.md`). Two writes produce identical bytes.

## Inputs

| Input | Purpose |
| --- | --- |
| `src/**/*.{ts,tsx}` | exported functions, command ids, surface usage |
| `src-tauri/src/lib.rs` | Rust functions and Tauri command ids |
| `src/assets/design/registry.json`, `design/registry.ludvig.json` | declared surfaces, nodes, tools, commands |
| `design/*.ludvig.json`, `src/assets/design/theme.*.json` | ludvig token blobs |
| `spine/`, `ludvig/` | canonical indices and layout descriptors |
| `*.md`, `*.csv` (excluding vendor/build dirs) | docs, acceptance criteria, decisions |
| `**/*.test.ts` | deterministic test definitions |
| `engine/oujiji/config.json` | expected docs, spine files, ludvig files, themes, surfaces, commands |

## Outputs (`engine/oujiji/out/`)

| Artifact | Contents |
| --- | --- |
| `inventory.json` | sorted records for every discovered item, plus `counts` and `gaps` |
| `test-matrix.json` | each function/feature/command mapped to tests, with `status`: `covered`, `untested`, or `planned` (declared in a registry but not implemented) |
| `definitions-of-success.json` | explicit doc criteria plus test-backed criteria |
| `changes.json` | additions/removals since `engine/oujiji/baseline.json` |
| `validation.json` | pass/warn/fail checks for doc, spine and ludvig accuracy |
| `manifest.md` | compact human/agent-readable summary |

All artifacts are stable for a stable tree: no wall-clock values, no absolute paths, no random ids.

## Invariants

1. Every scanner is pure: `(FileMap) -> sorted records`. No I/O inside scanners.
2. Change detection compares sorted snapshots against a committed baseline. The baseline is only
   refreshed by `bun run oujiji:accept` (or a first run when no baseline exists).
3. Validation failures exit non-zero so CI can gate on them.
4. `src/lib/engine.ts` is the Canvas workflow runner. Oujiji is a separate build-time engine;
   never conflate the two.
