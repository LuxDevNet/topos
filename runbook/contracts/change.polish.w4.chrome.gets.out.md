---
name: change.polish.w4.chrome.gets.out
description: Wave 4 "Chrome gets out of the work" — remove PageHead from work views and hide the bookmark bar on work surfaces while keeping every destination reachable.
---

# Contract: change.polish.w4.chrome.gets.out.1

## Shape
```json
{
  "id": "change.polish.w4.chrome.gets.out.1",
  "title": "Chrome gets out of the work: no PageHead on work views, no bookmark bar on work surfaces",
  "source": "feature.polish.window.finished",
  "status": "approved",
  "owner": "orchestrator",
  "files": [
    "src/PageViews.tsx",
    "src/App.tsx",
    "src/App.css",
    "src/chrome-work.test.tsx"
  ],
  "skills": ["deterministic-tests", "test-generation"],
  "contracts": ["change-contract", "feature-contract", "test-contract", "test-validation-contract", "definition-of-success-contract"],
  "tests": [
    "test.w4.pagehead.gone.work-views",
    "test.w4.pagehead.component.removed",
    "test.w4.newtab.keeps-own-title",
    "test.w4.bookmarksbar.hidden.work-surfaces",
    "test.w4.bookmarksbar.visible.chrome-surfaces",
    "test.w4.chrome.remains.work-surfaces",
    "test.w4.hidden-surfaces.reachable-via-existing-keys"
  ],
  "success": {
    "assertions": [
      "Item 5: code, canvas, notes, search, and agent render the tool only — no .page-head element (tab label, URL, permission string) appears in any work view",
      "Item 5: New Tab keeps its own title (nt-brand), untouched",
      "Item 31: the bookmarks bar (.bookmarks-bar) is absent on workspace.code, workspace.canvas, workspace.notes, browser.search, and service.agent_host, even when bookmarks visibility is on",
      "Item 31: the bookmarks bar still shows on browser.viewport (home), browser.history, service.policy, service.design, registry.tools, and page-web (external URL) views",
      "Item 31: rail (workspace-ribbon), tab strip, and omnibox remain rendered on all work surfaces",
      "Item 31: every surface where the bookmark bar is hidden has an existing key/command in src/assets/design/registry.json (see reachability table) — no new keys, no new commands",
      "All tests pass twice in a row with no network, clock, random, or order dependence"
    ],
    "evidence": [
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

## Source items
- **Item 5** (issue #6): "Work views render the tool only; PageHead (tab label, URL, permission string) gone. New Tab may keep its own title."
- **Item 31** (issue #32): "On code, canvas, notes, search, and agent, hide the bookmark bar. Rail, tabs, omnibox stay; every hidden destination remains reachable by a key that already exists."

## Current state on main (d4b4988) — verified facts
- `PageHead` is defined at `src/PageViews.tsx:19-29` (renders `.page-head` with `h2` label, `.url` span, `.perm` span) and is **exported but never rendered anywhere in `src/`** — no call sites exist. It is currently dead code.
- `.page-head` CSS rules live at `src/App.css:157-160`. The unrelated `.brain-page-head` rules (lines 836-838) belong to `src/modules/Brain.tsx` and must **not** be touched.
- The bookmarks bar renders at `src/App.tsx:2004-2013`, gated only by `bookmarksVisible` (state `bookmarks.visible`, default `false`, persisted via `kvSet`). No per-surface gating exists.
- `renderPage()` lives at `src/App.tsx:1603-1720`. Work surfaces: `workspace.notes`, `workspace.canvas`, `workspace.code` (`.page-ide`), `service.agent_host` (`.page-agent`), `browser.search`. Chrome surfaces: `browser.viewport` (home, `.page-home`), `browser.history`, `service.policy`, `service.design`, `registry.tools`, plus the `externalUrl` (`.page-web`) and widget-board branches.
- The workspace ribbon (`App.tsx:1851-1861`) renders surface buttons but filters out `browser.viewport`, `browser.search`, `browser.history`, `browser.bookmarks` — this filter is pre-existing and out of scope.
- `shell.bookmarksbar.toggle` (Ctrl+Alt+M) toggles `bookmarksVisible` globally; behavior on chrome surfaces is unchanged by this contract.

## Change spec

### Item 5 — PageHead removal (src/PageViews.tsx, src/App.css)
1. Delete the `PageHead` component from `src/PageViews.tsx`. If any call site appears by the time this work starts (e.g. after Wave 2/3 merges), remove the call with the component; the work view must render the tool only.
2. Remove the now-orphaned `.page-head` CSS rules from `src/App.css` (lines 157-160). Do not touch `.brain-page-head`.
3. New Tab keeps its own `nt-brand` title. No new title element is added anywhere.

### Item 31 — Bookmark bar hidden on work surfaces (src/App.tsx renderPage region, src/App.css if needed)
1. Introduce a deterministic predicate, e.g. `isWorkSurface(activeSurface)`, that is true for exactly: `workspace.code`, `workspace.canvas`, `workspace.notes`, `browser.search`, `service.agent_host`. All other surfaces (including `browser.viewport`, `browser.history`, `service.policy`, `service.design`, `registry.tools`, default home, `externalUrl`/`.page-web`, widget board) keep the current behavior.
2. Gate the bookmarks-bar render (`App.tsx:2004`) on `bookmarksVisible && !isWorkSurface(activeSurface)`. The `bookmarksVisible` state and its Ctrl+Alt+M toggle remain untouched — the preference still applies wherever the bar renders.
3. `src/App.css` only if a class hook is needed to express the gating state; no new colors, sizes, shadows, or motion values.
4. Rail (`workspace-ribbon`), tab strip, and omnibox are untouched.

### Item 31 — reachability verification (mandatory; no gaps found on d4b4988)
Every surface where the bookmark bar is hidden must remain reachable by a mechanism that already exists. Verified against `src/assets/design/registry.json` and `src/App.tsx`:

| Hidden surface | Existing key (registry `surfaces`/`commands`) | Also reachable via |
|---|---|---|
| `workspace.notes` | Ctrl+4 (registry.json line ~249) | Ctrl+K palette, workspace-ribbon button, sidebar tree tabs, Ctrl+N `note.new` inside the surface |
| `workspace.canvas` | Ctrl+5 (line ~272) | Ctrl+K palette, ribbon, sidebar tree, Ctrl+Enter `canvas.run` inside the surface |
| `workspace.code` | Ctrl+6 (line ~295) | Ctrl+K palette, ribbon, sidebar tree |
| `browser.search` | Ctrl+2 (line ~172) | Ctrl+L `omnibox.focus`, Ctrl+/ `search.focus`, Ctrl+K palette (omnibox submit opens the list — Wave 3 keeps this) |
| `service.agent_host` | Ctrl+7 (line ~321) | Ctrl+K palette, ribbon, sidebar tree |

Bookmarked destinations themselves remain reachable on work surfaces through the Ctrl+K palette (bookmarks are palette suggestions — `App.tsx:1469-1470`) and the `browser.bookmarks` side panel (top-bar Bookmarks button, `App.tsx:2092`). **No gaps to escalate.** The test `test.w4.hidden-surfaces.reachable-via-existing-keys` must enforce this table programmatically: for each of the five hidden surface ids, assert a registry command or surface key binding exists — so a future registry edit that removes a key fails the test instead of silently orphaning a surface.

## Test plan (deterministic, Vitest + jsdom, new file `src/chrome-work.test.tsx`)
Pattern after `src/shell.test.tsx` (mount App into a host div, `dispatchCommand`, `pressKey`, query by class). No network, no timers, no randomness; seed localStorage per test.

- `test.w4.pagehead.gone.work-views` — with `bookmarksVisible` on, open each of `workspace.code`, `workspace.canvas`, `workspace.notes`, `browser.search`, `service.agent_host`; assert `host.querySelector(".page-head")` is null and the module's own root (e.g. `.page-ide`, `.page-agent`) is present.
- `test.w4.pagehead.component.removed` — assert `PageHead` is no longer exported by `src/PageViews.tsx` (import must fail at typecheck level; test asserts the module has no `PageHead` export) and `.page-head` selectors are absent from `src/App.css` while `.brain-page-head` remains.
- `test.w4.newtab.keeps-own-title` — on `browser.viewport` (home), `.nt-brand` renders with text containing "topos".
- `test.w4.bookmarksbar.hidden.work-surfaces` — set `topos.bookmarks.visible` to `"true"` in localStorage before mount, then for each work surface assert `host.querySelector(".bookmarks-bar")` is null.
- `test.w4.bookmarksbar.visible.chrome-surfaces` — same seeding; on `browser.viewport`, `browser.history`, `service.policy`, `service.design`, `registry.tools` assert `.bookmarks-bar` is present; also via the `shell.bookmarksbar.toggle` command path.
- `test.w4.chrome.remains.work-surfaces` — on each work surface assert `.workspace-ribbon`, the tab strip, and the omnibox (title-bar address bar) are all still rendered.
- `test.w4.hidden-surfaces.reachable-via-existing-keys` — load `src/assets/design/registry.json`; for each of the five hidden surface ids assert (a) a `commands` entry whose `key` opens that surface, or (b) a `surfaces[id].key` binding exists. Failure output names the surface and its missing key.

## Assumptions and dependencies (stated against main d4b4988)
- Merge order is T1 → T2 → T3 → T4. Wave 2 (`.page` sizing) and Wave 3 (Search changes, omnibox submit path) may land first; this contract's selectors (`.page-head`, `.bookmarks-bar`, module roots) are assumed stable. If Wave 3 removes/relocates the omnibox submit path or Wave 2 renames page wrappers, this contract must be revised — do not widen file scope silently.
- `src/App.tsx` and `src/App.css` are shared with Waves 1, 2, 3, 5, 6, 7, 8. Conflicts are resolved at merge time by intent-aware reconciliation (orch-merge-reconciler). Wave 4 touches only the PageHead export, the `.page-head` CSS block, and the bookmarks-bar render gate to minimize conflict surface.
- Implementation agent is assigned by the orchestrator; default `test-engineer` writes `src/chrome-work.test.tsx`, the shell owner edits `App.tsx`/`PageViews.tsx`/`App.css`.

## Out of scope
- No new pages, no bookmark database, no hotkey editor, no browser settings.
- No changes to `bookmarksVisible` persistence semantics, `shell.bookmarksbar.toggle` key, or the ribbon's existing surface filter.
- No changes to `src/assets/design/registry.json` (commands/surfaces are read-only inputs here; registry changes need a ludvig-designer-owned contract).
- No new colors, fonts, shadows, motion durations, or emitted-file edits (`runbook/registry.json`, `spine/`, `ludvig/`, `docs/*` derived artifacts stay untouched unless `bun run emit:check` reports drift, in which case run the standard `oujiji:emit --write` flow and note it in the handoff).

## Definition of done
1. Contract `approved` by the orchestrator before any file in `files` is edited.
2. All seven test ids exist in `src/chrome-work.test.tsx` and pass twice consecutively via `bun x vitest run`.
3. Every gate in `success.evidence` is green; no hand-edited emitted files.
4. `release-critic` verifies independently and records a verdict with verbatim command output before status becomes `verified`.
