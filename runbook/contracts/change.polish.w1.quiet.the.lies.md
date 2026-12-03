---
name: change.polish.w1.quiet.the.lies
description: Change contract for Wave 1 "Quiet the lies" — remove leftover explanations and unmeasured figures from PageViews, App status/widget regions, and the Brain (memory) page, with deterministic render-level guard tests.
---

# Change Contract: Wave 1 — Quiet the lies

## Shape
```json
{
  "id": "change.polish.w1.quiet.the.lies.1",
  "title": "Wave 1 'Quiet the lies': delete leftover copy and unmeasured figures from page views, status bar, widget page, and memory page",
  "source": "feature.polish.window.finished",
  "status": "approved",
  "owner": "orchestrator",
  "files": [
    "src/PageViews.tsx",
    "src/App.tsx",
    "src/modules/Brain.tsx",
    "src/PageViews.test.tsx",
    "src/shell.test.tsx"
  ],
  "skills": ["repo-survey", "contract-first-feature", "deterministic-tests", "coverage-matrix"],
  "contracts": ["change-contract", "feature-contract", "definition-of-success-contract", "test-contract"],
  "tests": [
    "test.polish.w1.newtab.cardGone",
    "test.polish.w1.statusbar.measuredOnly",
    "test.polish.w1.widget.hintGone",
    "test.polish.w1.settings.realControlsOnly",
    "test.polish.w1.extensions.noStableIdColumn",
    "test.polish.w1.memory.realDataOnly",
    "test.polish.w1.downloads.emptyState",
    "test.polish.w1.history.noFakeStatus"
  ],
  "success": {
    "assertions": [
      "Leftover explanations are deleted: the widget 'Drag the widget…' line, the settings lead, and the memory lead are gone",
      "Anywhere a number is not measured, the number is removed and not replaced with a new metric",
      "New Tab 'Why it feels good' card is gone; the shortcut row and search field remain",
      "Status bar 'TOKENS' and 'WALL' spans are gone; Ready, contrast, and the real node count may stay",
      "Memory page shows real counts only; the canned count row and canned sentences are gone; the empty state is the page when storage is empty",
      "Downloads panel shows no hardcoded installer rows; when the list is empty the panel says the download list is empty",
      "History lists real session entries without a fake 'visited' status, or is empty when the stack is empty",
      "Settings shows only existing controls (ethos mode, theme, contrast, motion); poster rows are gone",
      "Extensions shows label and group at body size; the Validation column and the stable id are not on the default table"
    ],
    "evidence": [
      "bun run test",
      "bun x tsc --noEmit",
      "bun x tsc --noEmit -p tsconfig.engine.json",
      "bun x vitest run",
      "bun x vite build",
      "bun run validate",
      "bun run oujiji",
      "bun run emit:check"
    ]
  }
}
```

## Body

| Field | Value | Notes |
|---|---|---|
| `id` | `change.polish.w1.quiet.the.lies.1` | Deviation, see Validation rules: the id contains hyphens, which the change-contract id regex `^change\.[a-z0-9]+(\.[a-z0-9]+)+$` does not allow. The id is kept as instructed by the orchestrator; the orchestrator must either normalize the id (e.g. `change.polish.w1.quietthelies.1`) or amend the regex before `approved`. |
| `title` | Wave 1 "Quiet the lies" | Removes leftover explanation copy and unmeasured figures (items 8, 10, 14–18, 24, 30 of the polish plan). |
| `source` | `feature.polish.quiet.the.lies` | **No matching feature contract exists in `runbook/contracts/`** (verified against the contract directory and `runbook/registry.json`). This change contract references the id in good faith; the orchestrator must either author `feature.polish.quiet.the.lies` under `runbook/contracts/feature-contract.md` or re-point this field to the real source (GitHub issue #1, "Polish plan: make the current window feel finished", repo LuxDevNet/topos) before approval. No feature contract was invented here. |
| `status` | `draft` | Orchestrator approves later; no implementation before `approved` (change-contract invariant). |
| `owner` | `orchestrator` | Single work item. See Ownership analysis below. |
| `files` | 5 files, below | Every path exists on main `@ d4b4988` except `src/PageViews.test.tsx`, which is explicitly **newly created** by this change. |
| `tests` | 8 Vitest ids | Render-level, deterministic (jsdom, no network, no clock, no random, no order dependence). Detail below. |
| `success` | 9 assertions | Verbatim-in-intent from the Team T1 done-when list in the polish plan shared context. Evidence commands use the Windows `bun x` variants from the shared context; `bun run test` remains the canonical gate (see Evidence notes). |

### File scope (exact)

| File | Exists on main | Change | Why |
|---|---|---|---|
| `src/PageViews.tsx` | yes | edit | Delete the settings lead (`<p>Workspace behavior, search, appearance, accessibility and local data.</p>`, line ~113). Remove poster rows from `SettingsView` (see item 10 scope). Remove the stable-id `<code>` column from the default `ExtensionsView` table (line ~420) so the default table shows Label and Group, keeping the id available in the cards view. |
| `src/App.tsx` | yes | edit | Delete the widget hint line `<p className="hint">Drag the widget by its title. Leave it where you want it.</p>` (line 1607, `renderPage` widget branch). No `.bb-status` edit is expected — see drift note D1; the region at line 2101 is already measured-only, it is only covered by a guard test. |
| `src/modules/Brain.tsx` | yes | edit | Delete the memory lead `<p>Local knowledge, contacts, objects and sources for the research agent.</p>` (line 162). This file was **not** in the parent plan's expected file list — drift note D6 explains why it must be added: `MemoryView` in `PageViews.tsx` is a one-line wrapper that renders `BrainView`. |
| `src/PageViews.test.tsx` | **new** | create | New deterministic component tests for `NewTabView`, `SettingsView`, `ExtensionsView`, `SideDownloadsView` guard states. |
| `src/shell.test.tsx` | yes | edit | Append test cases for the full-app surfaces only reachable here (`.bb-status` content, widget page). The file already renders the app shell (line 629 already asserts the status strip contains no `TOKENS`); the new cases extend that pattern. |

### Tests (Vitest ids → assertion → file)

| Test id | Assertion under test | File |
|---|---|---|
| `test.polish.w1.newtab.cardGone` | `NewTabView` renders the search field and the shortcut hints (search field + `nt-foot` shortcut row) and never renders a "Why it feels good" string. | `src/PageViews.test.tsx` (new) |
| `test.polish.w1.statusbar.measuredOnly` | The rendered `.bb-status` contains the Ready/recording span and the measured `NODES` / `HISTORY` / `NOTES` counts, and contains no `TOKENS` or `WALL` span. | `src/shell.test.tsx` (append) |
| `test.polish.w1.widget.hintGone` | The widget tab renders no "Drag the widget" sentence. | `src/shell.test.tsx` (append) |
| `test.polish.w1.settings.realControlsOnly` | `SettingsView` renders no settings lead sentence; the ethos mode control, accessibility contrast/motion controls, and the Design tokens (theme) entry are present; no static poster row renders (the hardcoded Advanced grants table rows and the registry-recitation fact rows are gone — see item 10 scope). Numbers that remain are live state (counts, current scale). | `src/PageViews.test.tsx` (new) |
| `test.polish.w1.extensions.noStableIdColumn` | The default `ExtensionsView` table's visible columns are Label/Group (+ meta/permissions) and the first data cell is not a `<code>` stable id; no "Validation" column exists. | `src/PageViews.test.tsx` (new) |
| `test.polish.w1.memory.realDataOnly` | `BrainView` rendered against seeded empty storage shows the empty states ("No memories in this view…", "No topics yet", "No entries") and only real computed counts (0 where storage is empty); the memory lead sentence is absent; no canned count row or canned sentences render. | `src/PageViews.test.tsx` (new, rendering `BrainView` directly) |
| `test.polish.w1.downloads.emptyState` | `SideDownloadsView` with an empty download store renders the empty-state copy and no installer rows. | `src/PageViews.test.tsx` (new) |
| `test.polish.w1.history.noFakeStatus` | `HistoryView` fed real entries renders them without any "visited" status string, and renders its empty state when entries are empty. | `src/PageViews.test.tsx` (new, rendering `modules/History` directly with props) |

Test-quality rules (AGENTS.md rule 2): each test is deterministic — storage is seeded synchronously via the existing `lib/storage` KV helpers, no `Date.now()` assertions, no network, no random ids asserted, no cross-test order dependence. Tests that need `crypto.randomUUID`/time use the existing patterns in `src/ui.test.tsx` / `src/shell.test.tsx`.

### Item-by-item scope against current main (`@ d4b4988`)

| Item | Done-when (intent) | State on main | Wave 1 work |
|---|---|---|---|
| 24 | Delete leftover explanation: canvas hint sentence, widget "Drag the widget…" line, settings lead, memory lead | Widget line present (`App.tsx:1607`); settings lead present (`PageViews.tsx:113`); memory lead present (`Brain.tsx:162`); canvas hint sentence is in `src/modules/Canvas.tsx:848` | Delete the three in-scope lines. The canvas hint sentence is **out of scope** — see concern C1. |
| 30 | Anywhere a number is not measured, remove the number; do not replace it with a new metric | `.bb-status` numbers are measured (`graph.nodes.length`, `historyEntries.length`, `allNotes.length`); settings facts are live counts; Brain counts are computed from storage; no fake figures found in `src` | Guard test only (`test.polish.w1.statusbar.measuredOnly`, `test.polish.w1.memory.realDataOnly`, `test.polish.w1.settings.realControlsOnly`). No numbers may be added back. |
| 18 | New Tab "Why it feels good" card gone; shortcut row and search field remain | Card not present in `NewTabView`; search field and `nt-foot` shortcut row present | Guard test only. |
| 17 | `TOKENS 12.4k` and `WALL 03:12 / 30:00` spans gone; ready, contrast, real node count may stay | Already gone; `src/shell.test.tsx:629` already asserts the status strip contains no `TOKENS`; `.bb-status` shows Ready + measured counts | Extend the existing guard assertion; no `App.tsx` status edit needed. |
| 16 | Memory counts `[1, 4, 7, 12, 2, 0, 0]` and three canned sentences gone; page is the empty state | `Brain.tsx` is fully data-driven (`memoryKindCounts`, `buildBrainGraph`); canned counts/sentences not found in `src` | Guard test; the memory lead (item 24) is the remaining Brain edit. |
| 14 | Downloads lists two hardcoded ARM64 installer rows; panel says the download list is empty | `SideDownloadsView` renders real `DownloadRecord`s from `lib/downloads.ts` (KV-backed, no seeded rows); empty-state copy present (`PageViews.tsx:553`); no "ARM64" string in `src` | Guard test only. |
| 15 | History lists session surface ids without the fake "visited" status, or empty when the stack is empty; still dies with the window | `HistoryView` (`src/modules/History.tsx`) is entries-driven; no "visited" status string in `src`. A `SideHistoryView` (named in the parent plan) does not exist | Guard test only; no history file edit. |
| 10 | Settings shows only existing controls (ethos mode, theme, contrast, motion); poster rows gone | Ethos mode, accessibility (contrast/motion/scale), theme entry (Design tokens link), provider/layout, privacy actions are real. Poster candidates remain in the Advanced tab: the static hardcoded Grants table (three rows with literal `granted` / `approval` / `grant required`, `PageViews.tsx:217–219`) and registry-recitation fact rows (Focus ring / Min target / Target / Motion signature / spring / duration / Resource limits figures copied from `design/registry.ludvig.json`) | Remove the static grants table rows and recitation-only fact rows; keep live state. Ethos/registry reading of `REG.policy` for actual control values may stay. |
| 8 | Extensions shows label and group at body size; Validation column and stable id not on the default table | No "Validation" column exists (already gone). The default table still shows the stable id as a `<code>` first column (`PageViews.tsx:420–427`); label and group render via existing classes | Remove the stable-id column from the default table. The "body size" half is CSS: `src/App.css` is Wave 5 (T5)'s file — see concern C2. This contract only claims the structural `PageViews.tsx` change; it does not claim `App.css`. |

### Ownership analysis (single work item — no split)

The change-contract invariant requires every file in `files` to belong to one owning agent, with mixed ownership split into separate work items. All five files are `src/` UI implementation and are authored by the single implementing agent of Team T1 under the orchestrator: the three source files are one behavioral change (copy/figure removal), and the two test files ship in the same change because AGENTS.md rule 2 makes tests non-separable from a behavior change. No design token, spine, Ludvig blob, emitted artifact, or Rust file is touched, so no `ludvig-designer` / `spine-guardian` / `oujiji-engineer` / `tauri-bridge` ownership boundary is crossed. **One contract is therefore correct; no `change.polish.w1.*` split is required.** Verification is performed by `release-critic` (AGENTS.md rule; change-contract invariant) — it never authors this work.

### Drift audit (parent plan expectations vs current main `@ d4b4988`)

- **D1 — Item 17 already fixed on main.** The `TOKENS` / `WALL` spans no longer exist in `.bb-status` (`App.tsx:2101–2106`); `src/shell.test.tsx:629` already encodes the absence.
- **D2 — Item 18 already fixed on main.** No "Why it feels good" card exists in `NewTabView`.
- **D3 — Item 14 already fixed on main.** Downloads are KV-backed real records with an empty state; the two hardcoded ARM64 rows do not exist.
- **D4 — Item 15 already fixed on main.** History is real-entry-driven; the fake "visited" status and the `SideHistoryView` named in the parent plan do not exist (the surface is `src/modules/History.tsx`, outside Wave 1's expected file list).
- **D5 — Item 16 already fixed on main.** The canned counts and canned sentences are gone; `Brain.tsx` computes all figures from storage.
- **D6 — `src/modules/Brain.tsx` must be added to the file list.** The parent plan scoped the memory page to `src/PageViews.tsx`, but `MemoryView` is a one-line wrapper around `BrainView`; the memory lead lives in `Brain.tsx`.
- **D7 — Item 8 is half-done on main.** The Validation column is gone; the stable id on the default table remains and is the real remaining work.
- **D8 — Item 10's "theme" control is a link** (`Design tokens` → `onOpenDesign`), not an inline control; this satisfies "existing controls" in intent, and no new theme control may be invented (parent plan out-of-scope rules).

### Evidence notes

- The canonical gates are `bun run test`, `bun run validate`, `bun run oujiji`, `bun run emit:check` (AGENTS.md rule 5). On this Windows workstation WDAC blocks `node_modules/.bin` shims, so the local evidence uses the `bun x` equivalents listed in the shared context (`bun x tsc --noEmit`, `bun x tsc --noEmit -p tsconfig.engine.json`, `bun x vitest run`, `bun x vite build`). Both spellings are acceptable evidence; the invariant-required strings `bun run test` and `bun run validate` are included verbatim.
- Rust is not touched: no `cargo test --lib` evidence is required for this change.
- No emitted artifact should drift (no spine/ludvig/docs source changes); if `bun run emit:check` reports drift anyway, the orchestrator runs `bun run oujiji:emit -- --write --change change.derived.artifacts.1` and re-checks — never hand-edits.

## Invariants

- No file in `files` is modified before this contract is `approved` and referenced by the implementing task (change-contract invariant).
- Implementation touches **only** the five listed files. Any additional file (notably `src/App.css` for item 8's body size, or `src/modules/Canvas.tsx` for item 24's canvas hint) requires a contract change widening scope first.
- No new numbers, metrics, copy, colors, fonts, shadows, or motion durations are introduced (parent plan out-of-scope rules; item 30 forbids replacing removed numbers with new metrics).
- Sources of truth (`design/registry.ludvig.json`, `spine/`, `ludvig/`, `docs/*`) are read, never edited, by this change.
- Emitted files (`engine/oujiji/out/*`, `spine/`, `ludvig/`, `docs/issues.md`, `docs/todo.md`, `docs/changelog.csv`, `runbook/registry.json`) are never hand-edited.
- Every behavior change in this contract is covered by at least one deterministic test listed under `tests`; a green typecheck alone is not done.
- Verification is performed by `release-critic` with verbatim command output; `verified` status requires that verdict.

## Validation rules

- `id` must match `^change\.[a-z0-9]+(\.[a-z0-9]+)+$` before `approved` — **currently violated** because the orchestrator-specified id contains hyphens (`quiet.the.lies`). Resolve by normalizing the id or amending the pattern; do not approve while the rule and id disagree.
- Every `files` path exists on main or is marked newly created in the body: `src/PageViews.test.tsx` is newly created; the rest exist.
- Every `skills` and `contracts` value resolves in `runbook/registry.json` (verified: `repo-survey`, `contract-first-feature`, `deterministic-tests`, `coverage-matrix`; `change-contract`, `feature-contract`, `definition-of-success-contract`, `test-contract`).
- `source` must resolve before implementation: author `feature.polish.quiet.the.lies` or re-point to GitHub issue #1 / the polish plan document.
- No timestamp in the id or body; history is expressed through contract ids and status.
- `verified` requires a release-critic verdict with verbatim command output, including the item-by-item assertions above.
