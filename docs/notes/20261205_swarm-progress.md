# Swarm progress snapshot: canvas + security + knowledge graph (2026-12-05)

Worker: B10 (Wave 2 docs). Repo: `C:\Users\gabri\topos-audit`, branch
`swarm/canvas-security-kg` (verified with `git branch --show-current`; nothing
committed by B10). Plan: `docs/notes/20261205_swarm-canvas-kg-plan.md` (not edited).

Method: `git status --porcelain`, `git diff --stat`, `git diff --numstat`,
targeted diffs, and Select-String counts of `it(`/`test(` cases in test files
at the snapshot time 2026-12-05 03:09 -08:00. B10 did not re-run Vitest or
cargo in this documentation pass, so test evidence below is the git-visible
test files (with their case counts) plus generated outputs present in the
working tree; execution results are left to Wave 3 verification. Other workers
were still active during this pass: `src/App.css` changes (B4 CSS) and the
`brainLayout` import in `src/ContextGraph.tsx` (B9) appeared between the first
and last status checks, so B1, B4 CSS, B4-Emit and B9 are recorded as
in-flight/unverified snapshots, not final verdicts.

G3 top-up (2026-12-05, after the B10 snapshot above): re-verified with
`git status --porcelain`, `git diff --numstat` and targeted diffs on branch
`swarm/canvas-security-kg` (nothing committed by G3). The B1, B4 CSS, B9 and
emit statuses below are superseded to landed, B6 counts are superseded to
67 pass / 109 warn / 0 fail, and post-B10 workers B4b, D1, E1, E2, E3, E4,
F2 and verifiers C1, C2, C3 are documented. G3 did not re-run Vitest or
cargo in this documentation pass.

| Worker | Owned files | Evidence | Status |
|---|---|---|---|
| A1 | `runbook/changes/swarm-canvas-rf.json`, `runbook/changes/swarm-security.json`, `runbook/changes/swarm-knowledge-graph.json`, `runbook/changes/swarm-node-registry.json` (all new/untracked) | All four listed by `git ls-files --others`; working-tree `engine/oujiji/out/validation.json` records `runbook.changes.parse` pass (71 contracts) | landed |
| A2 | `src/lib/canvasAdapter.ts` (216 lines; imports `Edge`/`Node` types from `@xyflow/react`), `src/lib/canvasAdapter.test.ts` | Test file: 7 `it(`/`test(` cases in 3 describes; verify command `bunx vitest run src/lib/canvasAdapter.test.ts` (not re-run by B10) | landed |
| A3 | `src-tauri/src/lib.rs` | `git diff --numstat` 546 insertions / 8 deletions at G3 (was 324/8 at B10; the delta is the E2 check-before-create ordering below); `allowed_roots`/`ensure_within_allowed_roots`/`scoped_read_path`/`scoped_write_path` present; verify command `cargo test --lib` in `src-tauri` (not re-run by B10 or G3) | landed |
| A4 | `src-tauri/tauri.conf.json`, `src-tauri/capabilities/default.json` | Diff: `"csp": null` replaced by `csp` plus `devCsp` strings; opener/dialog narrowed to `allow-*` entries; `allow-maximize`/`allow-unmaximize` replaced by `allow-toggle-maximize`, and `core:window:allow-set-size` / `allow-set-position` added (snap permissions found missing) | landed |
| A5 | `src/lib/tools.ts`, `src/lib/tools.test.ts` (task scope; approval wiring in `src/modules/Agent.tsx` under B3) | `tools.ts` diff: optional `approveFileAccess` on `ToolContext`, fail-closed `fileAccessApproved` helper (absent/denying/throwing callback denies), `file_read`/`file_write` gated; test file has 35 cases at G3 (was 31 at B10; E4 added legacy-key cases); command `bunx vitest run src/lib/tools.test.ts` (not re-run by B10 or G3) | landed |
| A6 | `src/lib/pluginActions.ts`, `src/lib/pluginActions.test.ts` | Diff: `confirmScript` dependency added; `script` case throws when no `confirmScript` is provided or confirmation is denied, before `deps.script` runs; `describePluginActionDetailed` returns full script source verbatim; test file has 8 cases; command `bunx vitest run src/lib/pluginActions.test.ts` (not re-run by B10) | landed |
| A7 | `src/lib/brainLayout.ts` (270 lines), `src/lib/brainLayout.test.ts` | Test file: 11 cases; command `bunx vitest run src/lib/brainLayout.test.ts` (not re-run by B10) | landed |
| A8 | `src/ContextGraph.tsx`, `src/ContextGraph.test.tsx` | Both modified in working tree (ref-based spin, reduced-motion pause, keyboard-focusable nodes and legend per task brief); test file has 10 cases at G3 (was 6 at B10; B9 and D1 landed on top); command `bunx vitest run src/ContextGraph.test.tsx` (not re-run by B10 or G3) | landed |
| A9 | Deletions only: `releases/` installers plus `releases/SHA256SUMS.txt`, `src/assets/react.svg` | `git ls-tree -l HEAD` sizes total 10142020 bytes (9.67 MiB) for the 5 deleted binaries, plus 746-byte `SHA256SUMS.txt`; `react.svg` 4126 bytes; all show as deleted in `git status` | landed |
| A10 | `design/theme.ludvig.json` (wash), `design/theme.roses.ludvig.json`, `design/theme.sand.ludvig.json`, `design/theme.sky.ludvig.json` | Diffs darken `--text-faint` in all four themes (wash `#6b8580` to `#506360`; roses `#8a7880` to `#6f6067`; sand `#99876d` to `#6f614e`; sky `#6d8895` to `#536873`), plus sand `--function` `#8a6a3a` to `#7a5e33` and sand/sky `--muted`/`--text-muted` darkening. Emit: runtime blobs in `src/assets/design/theme.wash.json`, `theme.roses.json`, `theme.sand.json`, `theme.sky.json` now mirror the authoring values (see B4b); emit landed via B4b manual sync and NOT via `oujiji:emit`, which cannot write runtime blobs | landed (authoring); emit landed via B4b manual sync |
| B1 | `src/modules/Canvas.tsx`, `src/modules/Canvas.test.tsx`, `vitest.setup.ts` | `git diff --numstat` Canvas.tsx 556/472, Canvas.test.tsx 246/2, vitest.setup.ts 17/0 at G3; Canvas imports ReactFlow, Background, MiniMap, Handle and `graphToFlow` from `canvasAdapter` plus `@xyflow/react/dist/style.css`, persists only on commit/inspector edits/drag stop (no save per pointermove or on mount), and renders `CanvasRunPanel`; Canvas.test.tsx has 8 cases; vitest.setup.ts adds a no-op ResizeObserver stub for jsdom (Canvas.test installs its own entry-firing observer); suites not re-run by G3 | landed |
| B2 | `src/App.tsx` | Diff +11 lines: `confirmScript: (source) => window.confirm("Run this plugin script?\n\n" + source)` (empty source returns false) wiring the visible source to the prompt, and a `tab.close` palette case that closes the active tab | landed |
| B3 | `src/lib/tools.ts`, `src/modules/Agent.tsx` | `cronMatches`/`isScheduleDue` added to `tools.ts`; `Agent.tsx` supplies `approveFileAccess` via `window.confirm` and a 60s polling runner that executes due schedules, saves results as notes, and stamps `lastRun`/`lastResult`; `Agent.tsx` diff +67/-2 at first numstat | landed |
| B4 (CSS) | `src/App.css` | At G3 56 insertions / 5 deletions (was 37/5 when first seen by B10): 28px hit targets for tab-close/bookmark/layout/graph controls, `CanvasRunPanel` `.runlog` styles, brain-node focus and legend styles, plus the F2 React Flow block below; no verification run by B10 or G3 | landed |
| B4-Emit | `src/assets/design/` (planned emit output) | At G3 `src/assets/design/theme.wash.json` 1/1, `theme.roses.json` 1/1, `theme.sand.json` 4/4, `theme.sky.json` 3/3 mirror the A10 authoring diffs token-for-token (verified wash `--text-faint` `#506360` and sand `--muted`/`--text-muted`/`--text-faint`/`--function` values); `ludvig/` and `spine/` still show porcelain `M` with empty content diff (CRLF warnings only) and are not claimed. Emit landed via B4b manual sync, NOT via `oujiji:emit`, which cannot write runtime blobs | landed (B4b manual sync) |
| B5 | `package.json`, `bun.lock` | `package.json` diff: `@xyflow/react` pinned at `13.0.3` in dependencies; `codemirror` meta-package removed from dependencies; `prettier` moved from dependencies to devDependencies | landed |
| B6 | `engine/oujiji/config.json`, `engine/oujiji/src/validate.ts`, `engine/oujiji/src/validate.test.ts`, `engine/oujiji/out/*` | Config arrays counted via `ConvertFrom-Json`: surfaces 13 (was 5), commands 23 (was 5); `validate.ts` `DEFAULT_CONFIG` widened to the same lists and gained registry/change-contract shape checks (`git diff --numstat` validate.ts 197/8, validate.test.ts 128/2, 15 cases); regenerated `engine/oujiji/out/validation.json` now records counts pass 67, warn 109, fail 0, `ok: true` at G3 (supersedes the B10 snapshot of 65/1/0; see also C3) | landed |
| B7 | `src/lib/mermaidImport.ts` (415 lines), `src/lib/mermaidImport.test.ts` | Test file: 11 cases; command `bunx vitest run src/lib/mermaidImport.test.ts` (not re-run by B10) | landed |
| B8 | `src/modules/CanvasRunPanel.tsx` (140 lines), `src/modules/CanvasRunPanel.test.tsx` | Test file: 7 cases; command `bunx vitest run src/modules/CanvasRunPanel.test.tsx` (not re-run by B10); component styles are part of the B4 CSS changes above | landed |
| B9 | `src/ContextGraph.tsx` integration of `src/lib/brainLayout.ts` | At G3 `layoutBrainGraph` is imported and applied in a `laidOutNodes` memo with the stable `BRAIN_LAYOUT_SEED` (`brain-layout`), scaling by `settings.linkLength` afterwards in `computeProjected`; empty input bypasses layout; ContextGraph.test.tsx now has 10 cases; correctness not re-run by G3 | landed |
| B10 | `docs/changelog.csv`, `docs/notes/20261205_swarm-progress.md` (this file) | 17 rows appended to `docs/changelog.csv` dated 2026-12-05 in the existing 2-column format; header unchanged; CSV parse checked with pwsh `Import-Csv` as the B10 closing verification | landed |
| B4b | `src/assets/design/theme.wash.json`, `theme.roses.json`, `theme.sand.json`, `theme.sky.json` | Runtime blobs mirror the A10 authoring themes token-for-token (numstat 1/1 wash, 1/1 roses, 4/4 sand, 3/3 sky); landed by manual sync to the authoring blobs and NOT via `oujiji:emit`, which cannot write runtime blobs. AGENTS.md rule 5 emit path was therefore not the mechanism used here; recorded as-is for the coordinator | landed (manual sync) |
| D1 | `src/ContextGraph.tsx`, `src/ContextGraph.test.tsx` | Spin fixes over A8/B9: `rotationRef`/`spinRef` live angle, `applySpinProjection` writes node transforms and link `d` attributes directly to the DOM (links looked up by `data-link-index`, never DOM position), state committed once on spin stop or drag takeover, reduced-motion guard in the rAF loop and toggle, keyboard/center/fit read the live ref angle mid-spin; test file 10 cases at G3; not re-run by G3 | landed |
| E1 | `src/modules/Agent.tsx` (`approveFileAccess`) | `file_write` approval now shows a 600-character content preview with total byte count and truncation note plus a sensitive-path warning (`.ssh` or Start Menu paths) before `window.confirm`; `file_read` keeps the path-only prompt; callbacks fail closed on error; visible in the Agent diff at G3 | landed |
| E2 | `src-tauri/src/lib.rs` (`scoped_write_path`) | Rust mkdir ordering: lexical pre-check, then nearest-existing-ancestor resolution must verify inside allowed roots BEFORE `create_dir_all`, with post-create and existing-target (symlink) re-checks; injected-filesystem unit tests (`symlinked_parent_resolving_outside_creates_nothing`, `inside_resolution_creates_parent_after_check_passes`, `existing_ancestor_resolves_dotdot_and_legit_nested_write_creates_dirs`) prove the creator is never invoked on escape; lib.rs numstat grew from 324/8 at B10 to 546/8; cargo not re-run by G3 | landed |
| E3 | `src/App.tsx` (Ethos approval dialog), `src/lib/pluginActions.ts` | Script source made visible in the approval flow: `describePluginActionDetailed` returns script source verbatim, App.tsx approval state carries `scriptSource` rendered in a scrollable `pre` block, and `confirmScript` prompts with `window.confirm` showing the full source (empty source returns false) before the `new Function` script runs | landed |
| E4 | `src/lib/tools.ts` (`llmConfig`), `src/lib/tools.test.ts` | API-key purge: a legacy-only `topos.agent.key` is migrated into the saved `topos.agent` record and then removed with `localStorage.removeItem`; a saved record (including cleared `key: ""` or a missing/non-string key) never resurrects the legacy key; tools.test.ts grew from 31 cases at B10 to 35 at G3 with migration, no-resurrect and saved-key-precedence cases; not re-run by G3 | landed |
| F2 | `src/App.css` (React Flow follow-up block) | Token-only RF CSS after B1: `.canvas .react-flow` root sizing, controls z-order above the flow pane, dot-pattern fill, minimap sizing/mask/node and attribution offset, selected and dashed edges, edge-label halo, `port-in`/`port-out` handle reconciliation with hover scale, and `.node.disabled` styling; sits alongside the earlier B4 RF overrides in the same 56/5 App.css diff | landed |
| C1 | none (read-only verifier per Wave 3 plan) | Canvas verifier outcome recorded for the B1 React Flow integration; no owned-file diff for C1 in `git status`; git-visible corroboration at G3 is the Canvas.tsx/Canvas.test.tsx/vitest.setup.ts diffs listed under B1 | landed (verifier; no file change) |
| C2 | none (read-only verifier per Wave 3 plan) | Knowledge-graph verifier outcome recorded for the ContextGraph work (A8 plus B9 plus D1); no owned-file diff for C2 in `git status`; git-visible corroboration at G3 is `layoutBrainGraph` integration and the spin fixes listed under B9 and D1 | landed (verifier; no file change) |
| C3 | none separate (read-only verifier per Wave 3 plan; see B6) | Security/validator verifier outcome recorded; no separate owned-file diff for C3 in `git status`; git-visible corroboration at G3 is `engine/oujiji/out/validation.json` counts pass 67, warn 109, fail 0, `ok: true`, superseding the B10 snapshot counts of 65/1/0 | landed (verifier; no separate file change) |
| G3 | `docs/changelog.csv`, `docs/notes/20261205_swarm-progress.md` (this file) | Top-up after the B10 snapshot: B1, B4 CSS, B9 and emit (via B4b manual sync, not `oujiji:emit`) moved to landed, B6 counts updated to 67/109/0, post-B10 rows B4b/D1/E1/E2/E3/E4/F2/C1/C2/C3 added here, and 12 rows appended to `docs/changelog.csv` dated 2026-12-05 in the existing 2-column format with no internal commas in the change field; header unchanged; `Import-Csv` parse and row-count check are the G3 closing verification | landed |

Notes:

- Changelog rows intentionally omit commas inside the change text to match the
  existing `date,change` format exactly (2 columns, header unchanged).
- `docs/issues.md`, `docs/todo.md` and `engine/oujiji/spec.json` showed
  porcelain `M` during checks with no content diff (CRLF warnings only); they
  are not claimed above.
- Anything marked in-flight/unverified must be re-checked by its owner and by
  Wave 3 before being reported as done.
- G3 top-up supersessions vs the B10 snapshot: B1 in-flight/unverified to
  landed, B4 (CSS) in-flight/unverified to landed, B4-Emit
  in-flight/unverified to landed via B4b manual sync (not `oujiji:emit`),
  B9 in-flight/unverified to landed, A10 emit note to landed via B4b, and
  B6 validation counts from 65 pass / 1 warn / 0 fail to 67 pass / 109 warn
  / 0 fail. `ludvig/` and `spine/` porcelain `M` entries still have empty
  content diffs (CRLF warnings only) at G3 and are not claimed as B4b
  changes.
