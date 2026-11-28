# Issues

Known pre-launch issues. Status is `open`, `mitigated`, or `closed`. Each row is derived from a
real check in [objective.md](objective.md) or from a defect found while adding deterministic
tests. Closed rows keep their id so the history remains searchable.

<!-- oujiji:begin status -->
| ISS-010 | closed | medium | Derived artifact emitters need generated-file drift checks. | bun run oujiji:emit --check | Closed: emitters derive 9 files and emit:check fails on drift. |
<!-- oujiji:end status -->

| ID | Status | Severity | Issue | Evidence | Resolution |
|---|---|---|---|---|---|
| ISS-001 | closed | medium | `README.md` claimed 12 TypeScript tests after the suite grew. | `bun run test` reported a larger passing suite. | README no longer hard-codes a count; it points at the command output and `engine/oujiji/out/test-matrix.json`. |
| ISS-002 | closed | high | Required docs (`issues`, `changelog`, `todo`, `questions`, `objective`) did not exist. | `bun run validate` reported five `doc.missing.*` failures. | Created and linked from [objective.md](objective.md). |
| ISS-003 | closed | high | No canonical `spine/` or `ludvig/` indexes existed; only authoring blobs did. | `bun run validate` reported missing spine/ludvig files. | Added thin indexes that reference `design/registry.ludvig.json` and the theme blobs without duplicating them. |
| ISS-004 | mitigated | medium | Registry theme paths point to `*.ludvig.json` while the runtime imports `src/assets/design/theme.*.json`. | Source scan of `src/lib/design.ts`. | Both copies are inventoried by Oujiji; a single-path migration is deferred to a spine change contract. |
| ISS-005 | closed | high | `Save as` in the Code surface was unreachable: the sentinel `__saveas` was treated as a file path. | UI test `opens, edits and saves code files through the native bridge`. | `src/modules/Code.tsx` now detects the sentinel before resolving the active tab. |
| ISS-006 | mitigated | low | jsdom logs `Not implemented: navigation` during a UI test because it cannot perform top-level navigation. | `src/ui.test.tsx` stderr. | Non-fatal and isolated to jsdom; components prevent default and tests assert the `href` or callback instead of navigation. |
| ISS-007 | open | high | Most Tauri commands have no Rust-side unit test; the default suite covers parsers only. | `cd src-tauri && cargo test --lib` reports 9 unit tests (1 live ignored). | Parser and webview-script/safety tests exist; command-level tests for every IPC command remain. |
| ISS-008 | open | medium | Coverage matrix still lists untested rows where an implemented function or declared id is not named in a deterministic test. | `engine/oujiji/out/test-matrix.json` reports 289 `untested` and 12 `planned` rows. `planned` means declared in a registry but not implemented and is tracked by `docs/PLAN.md`, not a coverage gap. | Close through the `coverage-gap-closure` workflow, not by weakening assertions. |
| ISS-009 | mitigated | medium | Oujiji inventories but does not yet generate docs, spine or ludvig blobs. | `bun run emit:check` derives 9 files from the authoring sources. | Emitters now derive spine, ludvig, fenced doc regions and the engine spec with `--check`/`--write`; emitting Canvas feature/function blobs remains deferred. |
| ISS-010 | closed | medium | Derived artifact emitters need generated-file drift checks. | `bun run oujiji:emit --check` | Emitters derive 9 files; `emit:check` fails on any drift. |
| ISS-011 | mitigated | medium | A green test suite did not prove that tests assert the desired outcome or that probes are linked to real tests. | `bun run test:validate` ran 8 outcome probes with 0 invalid tests; flipping an `expected` value failed with that probe id. | Owner `test-ops`: added `probes.ts`, `test-validate.ts`, its CLI and deterministic validator tests. Probe-linked coverage is enforced; tests outside probes remain informational until the coverage gate closes them. |
| ISS-012 | mitigated | high | Topos was not browser-grade: the iframe webview blocked framed sites and the tab, privacy, extension, sync and document surfaces present in 33 surveyed browsers are missing. | `research/browser-gap-analysis.md` maps official-source capability signals onto `docs/README.md`, `docs/PLAN.md` and the source tree; P0 items are enumerated there. | Owner `feature-architect`: native child webviews now render each web tab (no frame headers), with per-tab history and download reporting. Privacy, sync and the remaining research P0 surfaces stay open. |
| ISS-013 | closed | high | Five handoff defects remained in 0.3.0: bottom-bar hover reflow, Canvas graph/node JSON conflation, Canvas id collisions, fragile history topic renames, and an unbounded search cache. | `src/shell.test.tsx`, `src/ui.test.tsx`, `src/lib/history.test.ts` and `src/lib/searchCache.test.ts` now cover each defect; `bun run test` passes. | Fixed with deterministic tests; see `docs/HANDOFF.md` B1–B5. |
| ISS-014 | closed | medium | The release workflow built Windows x64 and Linux x64 but not Windows ARM64; the 0.3.0 ARM64 installers were local-host artifacts. | `.github/workflows/release.yml` matrix now includes `windows-arm64` with `aarch64-pc-windows-msvc`. | CI matrix executed successfully for `v0.3.0`; all six published assets verify against `SHA256SUMS.txt`. |
| ISS-015 | closed | high | Post-0.3.0 defects: frame-refused sites, URL subheader, per-window history, missing tab groups, canvas add/no-op nodes, thin search results, no AI summary, missing IDE pages/Prettier, no window snap, duplicate Design page, find without scroll, empty downloads, lost workspace and inert plugins. | `bun run test` (286 tests), `bun run build`, `cargo test --lib` 10/1, and the new `src/lib/workspace.test.ts` / `findInPage` / `downloads` / `summary` / `pluginActions` suites. | Fixed under `docs/changes/change.browser.workspace.1.md`; evidence is listed there and in `docs/todo.md`. |

## Rules

- Never close an issue by editing a source of truth to make a check pass.
- Do not record an issue as closed without an evidence command in [objective.md](objective.md).
- Every new issue must name an owner agent from [AGENTS.md](AGENTS.md) before work starts.
