# Topos 0.4.2 release record

- Date: 2026-12-05
- Version: 0.4.2
- Previous release record: `docs/release/RELEASE-0.4.0.md` (v0.4.0)
- Release branch: `swarm/canvas-security-kg`
- Base commit: `be56a8c` (HEAD at time of writing; swarm changes are uncommitted
  working-tree changes on top of it)
- GitHub repository: https://github.com/LuxDevNet/topos
- Status: **pending release** — swarm code landed in the working tree; final
  gates, installer builds, and publication have not been executed for this
  record (see Verification and Pending).

## Summary

Topos 0.4.2 is the canvas + security + knowledge-graph swarm release. It puts
the canvas work surface on React Flow (`@xyflow/react` 13.0.3), hardens the
Tauri/agent/plugin trust boundaries (CSP, Rust allowed-roots file scoping,
default-deny agent file tools with content-preview consent, and visible-source
plugin script confirmation), fixes the palette `tab.close` command and the
non-running scheduler, gives the knowledge graph a seeded force layout with
ref-based spin and keyboard navigation, adds a Mermaid flowchart importer
module and a reusable brain-layout module, and widens oujiji coverage to
13/13 surfaces and 23/23 commands with config↔registry drift failing
validation. Repository deadweight (in-repo installer binaries, the
`codemirror` meta-package) is removed.

Version sources read `0.4.2` at time of writing in `package.json`,
`src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`, and
`src-tauri/Cargo.lock`. Commit and tag are **pending**.

## Highlights

### Canvas on React Flow

- `@xyflow/react` pinned at `13.0.3` in `package.json` dependencies.
- `src/lib/canvasAdapter.ts` is the pure adapter between the persisted
  `CanvasGraph` and React Flow: `graphToFlow` / `flowToGraph`, typed
  `CanvasFlowNode` / `CanvasFlowEdge`.
- `src/modules/Canvas.tsx` renders the canvas on `ReactFlow` (inside
  `ReactFlowProvider`) with `Background` (dots, gap = grid), a pannable and
  zoomable `MiniMap` (bottom-right), and grid snapping (`snapToGrid`,
  `snapGrid={[GRID, GRID]}`, `GRID = 22`).
- Save-on-drag-end: node-position changes during a drag update state only —
  no save per pointermove, and mounting the canvas no longer writes the
  graph. `handleNodeDragStop` / `handleSelectionDragStop` call
  `persistDragStop`, which is the path that persists after a drag ends.
  Other explicit mutations (add/delete/edit/connect/undo/redo/reset/layout,
  inspector edits) persist through `commit()` / `persist()`.
- Run panel: `src/modules/CanvasRunPanel.tsx` is integrated in `Canvas.tsx`
  (`<CanvasRunPanel events={events} onClear={clearRunlog} />`). It groups run
  events by node label, newest first, with expandable output; the rendered
  list is capped (`maxShown`, default 100, newest kept, "showing X of Y"),
  and Clear empties the run log and per-node state.

### Security

- CSP + devCsp: `src-tauri/tauri.conf.json` now sets explicit `csp` and
  `devCsp` strings (previously `csp: null`). Both default to `'self'` with
  `frame-src 'none'`, `object-src 'none'`, `base-uri 'self'`, and
  `frame-ancestors 'none'`; the dev policy additionally allows dev-server
  websocket/localhost connections.
- Rust allowed-roots file scoping: `src-tauri/src/lib.rs` adds
  `allowed_roots()`, `ensure_within_allowed_roots()`, `scoped_read_path()`,
  and `scoped_write_path()`. The native read/write commands resolve paths
  through these helpers, which require absolute paths inside an allowed
  root and reject `..` escapes, empty roots, and outside-root targets —
  including for paths that do not exist yet on the write side.
- Agent file tools are default-deny: in `src/lib/tools.ts`,
  `fileAccessApproved()` returns false when no `approveFileAccess` callback
  is supplied, and a denying or throwing callback also denies. `file_read`
  and `file_write` return an error unless approval is granted.
- Content-preview consent: `src/modules/Agent.tsx` supplies
  `approveFileAccess`. Writes prompt with the target path, byte count, a
  600-character content preview (with a truncation note) and a warning for
  sensitive paths (`.ssh`, `.env`, startup locations, shell scripts, etc.);
  reads prompt with the path. Any exception denies access.
- Plugin script confirm with visible source: `src/lib/pluginActions.ts`
  requires a `confirmScript` dependency — a `script` action throws before
  running when no confirmer is provided or confirmation is denied, and
  `describePluginActionDetailed()` returns the full script source verbatim
  (no truncation). `src/App.tsx` wires the confirmer to
  `window.confirm("Run this plugin script?\n\n" + source)`; an empty source
  is denied.
- Scheduler actually runs: `src/modules/Agent.tsx` polls every 60s
  (`setInterval`, guarded against overlapping ticks), runs due schedules via
  `isScheduleDue` / `webSearch`, saves each result as a "Scheduled search"
  note, and stamps `lastRun` / `lastResult` on success and on handled
  per-schedule failure (failures never kill the interval). Results are
  merged back into the latest stored schedule list so concurrent
  add/remove edits are not clobbered.
- `tab.close` palette fix: the command palette / `runCommand` path in
  `src/App.tsx` now handles `tab.close` by closing the active tab (the
  palette carries no payload, unlike the context-menu dispatch, which
  passes the clicked tab id) and announces "No tab to close" when there is
  no active tab.

### Knowledge graph

- Seeded force layout: `src/lib/brainLayout.ts` exports
  `layoutBrainGraph()` — a deterministic 3D force layout (repulsion, link
  spring, gravity, capped steps) with seeded spherical placement and jitter
  derived from node ids via an FNV-1a hash. No clock or unseeded randomness:
  the same nodes/links/seed always produce the same layout.
- Integration: `src/ContextGraph.tsx` lays out props through
  `layoutBrainGraph(nodes, links, { seed: BRAIN_LAYOUT_SEED })` before
  projection, with a stable seed so the layout does not jump between renders.
- Ref-based spin: the orbit spin loop advances a rotation ref via
  `requestAnimationFrame` and writes projected transforms directly to the
  DOM, committing React state once when spinning stops or a drag takes
  over. Reduced-motion preference pauses/blocks auto-spin.
- Keyboard nodes: graph nodes are focusable (`tabIndex={0}`); Enter/Space
  selects a node and arrow keys move focus to the nearest node in that
  direction (direction-weighted score, deterministic tie-breaking by
  distance then node id).
- Legend: a `brain-graph-legend` list (`role="list"`,
  `aria-label="Graph legend: node kinds"`) lists each node-kind dot/item.

### Import and layout modules

- Mermaid flowchart importer module: `src/lib/mermaidImport.ts` exports
  `importMermaidFlowchart()` (aliases `parseMermaidFlowchart`,
  `mermaidToCanvasGraph`, `importMermaid`), converting a deterministic
  Mermaid flowchart subset (`flowchart TD|LR`, `graph TB|LR`, edge labels,
  subgraphs) into a `CanvasGraph` with layout positions and parse warnings.
  **Pending:** this is module-only so far — no UI surface imports it yet
  (only its test does).
- Brain layout module: `src/lib/brainLayout.ts` (above), consumed by
  `src/ContextGraph.tsx`.

### oujiji coverage and validator

- Coverage widened in `engine/oujiji/config.json` (and the validator's
  `DEFAULT_CONFIG` in `engine/oujiji/src/validate.ts`): 13 surfaces and
  23 commands. At time of writing, the generated
  `engine/oujiji/out/validation.json` records `config.registry.surfaces`
  (13) and `config.registry.commands` (23) as pass — i.e. 13/13 surfaces
  and 23/23 commands match `design/registry.ludvig.json`. Final re-run is
  pending (see Verification).
- Config↔registry drift now fails: `validate.ts` compares the config
  surfaces/commands against the ids derived from
  `design/registry.ludvig.json`; drift in either direction, or an
  unparseable/missing registry, is a `fail` check
  (`config.registry.<group>`).
- Contract shape warns: legacy change contracts in `runbook/changes/` that
  miss required fields (`id` shape, `contracts`, `files`) or reference
  paths outside the readable tree produce warn-level
  `runbook.changes.shape.*` checks instead of silent passes; unparseable
  contracts and duplicate contract ids still fail.

### Repository hygiene (deadweight)

- In-repo installer binaries deleted from the working tree: the
  `releases/` folder's `SHA256SUMS.txt` and five binaries
  (`Topos-0.1.0-arm64-setup.exe`, `topos_0.2.0_arm64-setup.exe`,
  `topos_0.2.1_arm64-setup.exe`, `topos_0.3.0_arm64-setup.exe`,
  `topos_0.3.0_arm64_en-US.msi`) no longer exist in the repo. This removes
  only the in-repo copies; it does **not** remove any asset from an
  existing GitHub Release.
- `codemirror` meta-package removed from `package.json` dependencies (the
  scoped `@codemirror/*` packages remain).
- `prettier` moved from dependencies to `devDependencies`
  (`^3.10.1` unchanged).

Change contracts for this swarm are present in the working tree:
`runbook/changes/swarm-canvas-rf.json`, `swarm-security.json`,
`swarm-knowledge-graph.json`, and `swarm-node-registry.json`.

## Installers

Expected v0.4.2 assets (names derived from the Tauri bundle naming in
`.github/workflows/release.yml`; **none built or uploaded yet for 0.4.2**):

- Windows x64: `topos_0.4.2_x64-setup.exe` (NSIS),
  `topos_0.4.2_x64_en-US.msi`
- Windows ARM64: `topos_0.4.2_arm64-setup.exe` (NSIS),
  `topos_0.4.2_arm64_en-US.msi`
- Linux x64: `topos_0.4.2_amd64.AppImage`, `topos_0.4.2_amd64.deb`
- `SHA256SUMS.txt` covering the published assets (generated by the release
  workflow over the exact uploaded bytes)
- Android (separate CI workflow, `.github/workflows/android-apk.yml`):
  debug APKs for `aarch64` and `armv7`, uploaded as workflow artifacts
  `topos-debug-apk-aarch64` / `topos-debug-apk-armv7`. As the workflows
  stand, the release publish job does not attach these APKs to the GitHub
  Release; treat them as CI artifacts unless they are manually uploaded.

Provenance and signing boundaries:

- Release workflow runner: the `build` job in
  `.github/workflows/release.yml` is pinned to `runs-on: boat`. At time of
  writing, **0 boat runners were registered**, so the tag workflow's build
  job is pending/blocked until a boat runner registers. If v0.4.2 artifacts
  are built locally instead, they must be described as **manual-upload
  provenance**, not CI-built, and `SHA256SUMS.txt` must be generated over
  the exact uploaded files.
- Installers are unsigned and may trigger SmartScreen.
- Android APKs are debug-signed (`tauri android build --apk --debug` in
  `android-apk.yml`); they are not release-signed store builds.
- Windows ARM64 runtime is unproven on ARM64 hardware in this record; no
  install/startup evidence is claimed for 0.4.2 yet. Linux runtime
  execution likewise requires a Linux host and is not claimed here.

## Verification

No gate results are claimed as final in this record. At time of writing,
the following are **pending final run** (test files for the landed modules
are present in the working tree; presence is not a pass result):

- `bun run test`: **pending final run**. Test companions present include
  `src/lib/canvasAdapter.test.ts`, `src/lib/brainLayout.test.ts`,
  `src/lib/mermaidImport.test.ts`, `src/lib/tools.test.ts`,
  `src/lib/pluginActions.test.ts`, `src/modules/CanvasRunPanel.test.tsx`,
  `src/modules/Canvas.test.tsx`, `src/ContextGraph.test.tsx`, and
  `engine/oujiji/src/validate.test.ts`.
- `bun run validate`: **pending final run**. The generated
  `engine/oujiji/out/validation.json` present in the working tree records
  `ok: true` with pass 67 / warn 109 / fail 0, including the
  `config.registry.surfaces` (13) and `config.registry.commands` (23)
  passes and the warn-level `runbook.changes.shape.*` checks. This is a
  snapshot of a generated file, not a gate result claimed by this record.
- `bun run oujiji`: **pending final run**.
- `bun run emit:check`: **pending final run**. Emitted design outputs under
  `src/assets/design/` are present and modified in the working tree;
  check status is not claimed here.
- `bun run build`: **pending final run**.
- `cd src-tauri && cargo test --lib`: **pending final run**. Rust tests
  covering the allowed-roots scoping are present in
  `src-tauri/src/lib.rs`; no result is claimed here.

## Boundaries

- This record does not claim a completed independent security review. The
  CSP, allowed-roots, default-deny, and confirmation changes above are
  landed code, not an audit verdict.
- Installers (when built) are unsigned and may trigger SmartScreen; APKs
  are debug-signed. See Installers for provenance boundaries, including
  the boat-runner status and manual-upload labelling if applicable.
- Windows ARM64 and Linux runtime execution are unproven for 0.4.2 in this
  record; packaging existing is not runtime proof.
- The Mermaid importer is a landed module without a UI surface yet.
- `.github/workflows/release.yml` still publishes the 0.4.0 highlights body
  and references `docs/release/RELEASE-0.4.0.md` /
  `RELEASE-MAP-0.4.0.md`. Updating that body for 0.4.2 is **pending**
  before tagging.

## Pending before release

1. Run the final gates above (`bun run test`, `bun run validate`,
   `bun run oujiji`, `bun run emit:check`, `bun run build`,
   `cd src-tauri && cargo test --lib`) and replace the pending markers
   with their actual results.
2. Commit the swarm working tree, bump/tag `v0.4.2`, and update the
   `release.yml` release body (highlight text and 0.4.0 references).
3. Build the expected installer assets and upload them (CI via a
   registered boat runner, or local builds with manual-upload provenance
   stated), generate `SHA256SUMS.txt` over the exact uploaded bytes, and
   record sizes/hashes plus install/startup evidence here.
4. Build the Android debug APKs in CI and decide whether they ship as
   workflow artifacts only or are also attached to the release.
5. Obtain ARM64-on-hardware and Linux-host runtime evidence if runtime
   support for those platforms is to be claimed.
