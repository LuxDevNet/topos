---
name: change.polish.w3.one.search
description: Wave 3 "One search" — the results page loses its query form and provider select, and the results collapse to one list of host/title/snippet rows with a single status line, all driven by presentResults.
---

# Contract: change.polish.w3.one.search.1

## Shape
```json
{
  "id": "change.polish.w3.one.search.1",
  "title": "One search: no query form, no provider select on the results page, one presentResults list with one status line",
  "source": "feature.polish.window.finished",
  "status": "approved",
  "owner": "orchestrator",
  "files": [
    "src/modules/Search.tsx",
    "src/App.tsx",
    "src/ui.test.tsx",
    "src/modules/Search.test.tsx",
    "src/searchOmnibox.test.tsx"
  ],
  "skills": ["deterministic-tests", "test-generation"],
  "contracts": ["change-contract", "feature-contract", "test-contract", "test-validation-contract", "definition-of-success-contract"],
  "tests": [
    "test.w3.search.no-query-form",
    "test.w3.search.no-provider-select.results-page",
    "test.w3.search.provider-still-wired",
    "test.w3.search.rows-presentResults",
    "test.w3.search.one-status-line",
    "test.w3.omnibox.submit-opens-results"
  ],
  "success": {
    "assertions": [
      "Item 6: the search results page (browser.search / .search-module) renders no query form — no <form>, no text/search input inside the module — and this stays true after the change (regression guard)",
      "Item 6: submitting the omnibox still opens the list — runSearch (App.tsx:469-482) and submitOmni (App.tsx:692+) are unchanged; an omnibox submit navigates to browser.search and .search-module renders .results rows",
      "Item 7: the provider select is gone from the results page — the omnibox form no longer renders select.omni-provider (App.tsx:1925-1932 removed); no <select> is rendered by .search-module or the omnibox",
      "Item 7: the stored provider still drives the search — provider state (App.tsx:117), setSearchProvider, changeProvider (App.tsx:629-634), and the provider prop passed to <Search> (App.tsx:1637) stay; webSearch in src/lib/tools.ts keeps using the stored provider; the ProfileMenu select (src/ProfileMenu.tsx ~49-51) and the SettingsView provider control (service.policy, App.tsx:1685-1686) remain — those are not on the results page",
      "Item 27: every rendered row is built from presentResults (src/lib/searchView.ts) and shows host, title (link), snippet in that order; data equals presentResults(results) exactly — no rank numbers, no per-row engine chips, no full-URL line in any layout",
      "Item 27: the status region is one line — a single status span containing the result count (query echo and provider label allowed inside it); the three-span status row and the .search-note hint span are gone from .search-status",
      "Existing tests updated only where the old row/status anatomy was asserted (src/ui.test.tsx lines 109-151): the .engine-chip assertion is replaced by row-anatomy assertions; the six data-layout container assertions remain passing",
      "All tests pass twice in a row with no network, clock, random, or order dependence"
    ],
    "evidence": [
      "bun run test (executed as bun x vitest run on this Windows host — WDAC blocks node_modules/.bin shims)",
      "bun run validate",
      "bun x tsc --noEmit",
      "bun x tsc --noEmit -p tsconfig.engine.json",
      "bun x vitest run",
      "bun x vite build",
      "bun run oujiji",
      "bun run emit:check"
    ]
  }
}
```

## Source items
- **Item 6** (issue #7): "The results page has no query form; submitting the omnibox still opens the list."
- **Item 7** (issue #8): "The provider select is gone from the results page; the stored provider still drives the search."
- **Item 27** (issue #28): "Search results are the list: host, title, snippet. Status is one line. Same data as `presentResults`."

## Current state on main (d4b4988) — verified facts
- `Search.tsx` receives `initialQuery, provider, layout, runId, recentSearches, onRunSearch, onOpenResult` from `App.tsx:1635-1647`. Provider state lives in `App.tsx:117` (`useState(() => searchProvider())`); `changeProvider` (`App.tsx:629-634`) writes the stored provider via `setSearchProvider` and re-runs the search when the search surface is active.
- The omnibox form (`App.tsx:1923-1973`) renders `select.omni-provider` with the five options (google, duckduckgo, bing, searxng, auto) at lines 1925-1932. This is the **only provider select visible while the results page is open** — it is the item 7 target. Two other provider selects exist and are **not** on the results page, so they stay: `src/ProfileMenu.tsx` (~lines 49-51, `aria-label="Search provider"`) and `SettingsView` via `service.policy` (`App.tsx:1685-1686`).
- `Search.tsx` itself renders no form, no input, and no select — `src/ui.test.tsx:119-120` already asserts `all("input")` and `all("select")` are empty inside the module. Item 6 is therefore a regression guard, not new markup removal.
- `webSearch` (used by `Search.tsx:71`) resolves the provider internally from `searchProvider()` in `src/lib/tools.ts`; the `provider` prop in `Search.tsx` is used only for the cache key (`searchCacheKey`, line 34), cache invalidation on change (lines 35-43, 87-91), and the status label (line 274). Removing the visible select cannot change what drives the search.
- Row anatomy today: rank number, engine chip (`span.engine`), full URL line (`div.url`), snippet — repeated across six layout variants (cards/classic/compact/magazine/split/reader, `Search.tsx:160-266`), with rank/engine/url placement differing per variant.
- Status today: `.search-status` (`Search.tsx:270-281`) renders up to four spans: query echo, provider label, count, plus a permanent `.search-note` hint ("Click opens here · Ctrl-click opens a new tab").
- `src/lib/searchView.ts#presentResults` already exists (dedupes by canonical URL, clips title to 90 and snippet to 160, `hostOf` strips `www.`) and is tested in `src/lib/searchView.test.ts` — but **no code imports it yet**; `Search.tsx` does not use it. Item 27 wires the component to it.
- The split layout keeps a two-pane structure (list buttons + preview pane, `Search.tsx:212-235`). The AI summary section (`Search.tsx:283-307`), the empty state (`Search.tsx:308-322`), and recent searches are out of this contract's scope and stay as-is.

## Change spec

### Item 6 — no query form; omnibox still opens the list (src/modules/Search.tsx; src/App.tsx only if needed)
1. `Search.tsx` continues to render no `<form>` and no text/search input anywhere in `.search-module`, with or without a query. No markup is added; the empty state keeps pointing users at the address bar ("Search from the address bar").
2. The omnibox submit path is unchanged: `submitOmni` → `runSearch` → `navigateCurrentSurface("browser.search", q)`. `src/App.tsx` is listed as conditionally in scope: if and only if implementing item 6/7 requires a touch there beyond the select removal (e.g. an unused-import cleanup after the select is gone), that touch is limited to the omnibox form region (`App.tsx:1920-1975`) and its now-unused imports. Nothing else in `App.tsx` may change under this contract.

### Item 7 — provider select leaves the results page (src/App.tsx, src/modules/Search.tsx)
1. Delete `select.omni-provider` from the omnibox form (`App.tsx:1925-1932`). The rest of the omnibox (lead icon, separator, input, Go button) is untouched — the omnibox itself stays (Wave 4 owns chrome removal; its contract already depends on the omnibox remaining).
2. **Wiring stays exactly as it is on main.** Keep, unchanged: the `provider` state and `setSearchProvider` (`App.tsx:117, 630-631`), `changeProvider` (`App.tsx:629-634`, still consumed by ProfileMenu and SettingsView), the `provider={provider}` prop on `<Search>` (`App.tsx:1637`), and `Search.tsx`'s use of the prop for the cache key, invalidation, and the status label. The stored provider keeps driving `webSearch`; only the visible control is removed. Do **not** remove the ProfileMenu or SettingsView selects — the provider must remain changeable, just not from the results page.
3. If the `SearchProvider` type import in `App.tsx` becomes unused after the removal, drop the unused import; typecheck gates this.
4. `Search.tsx` needs no structural change for item 7 beyond what item 27 already does — it renders no select today and must continue not to.

### Item 27 — the list is host/title/snippet with one status line (src/modules/Search.tsx)
1. Build every row from `presentResults(results)` (import from `../lib/searchView`). Row content is exactly the presented row's `host`, `title` (rendered as the link, `href = r.url`), and `snippet`, in that visual order. The rendered data must equal `presentResults(results)` — same dedupe, same clipping, same order.
2. Remove from every layout: rank numbers (`.rank`, `.result-rank`, `.reader-index`), per-row engine chips (`span.engine`), and the full-URL line (`div.url`) — the URL is carried by the link `href`; the host span replaces the URL display. The host renders as a plain span (inherited module styles); **do not edit `src/App.css`** for this — if a style hook feels genuinely required, escalate instead of widening scope (Wave 5 and 6 own `App.css`).
3. All six layout containers and their `data-layout` wrappers stay, and the stored `layout` prop keeps driving which container renders (the bottom-bar layout group at `App.tsx:2093-2100` is untouched). Every layout renders the same row anatomy from `presentResults`; in the split layout the snippet lives in the existing preview pane, so its list row shows host + title and the preview shows title + snippet — both panes derive from the same presented row. Removing layout variants is not in this contract.
4. Status: `.search-status` renders exactly one line — a single span containing the result count, with the query echo and provider label allowed inside the same span (e.g. "Results for paris — 12 results · Google"). The three-span status row collapses into it, and the `.search-note` hint span is removed from `.search-status` (its guidance already exists in the empty state; this is the only copy removal in this contract — all other clutter copy belongs to Wave 1). Error state (`search-error` with Retry) is unchanged.

## Test plan (deterministic, Vitest + jsdom, two new files + one targeted update)
Pattern after `src/ui.test.tsx` (createRoot + act, `vi.mock("@tauri-apps/api/core")`, seed results via `call.mockResolvedValue` or `writeSearchCache`) and `src/shell.test.tsx` (mount the full App). No network — every fetch path is mocked; no timers, no randomness; `localStorage.clear()` per test.

New file `src/modules/Search.test.tsx` (component level):
- `test.w3.search.no-query-form` — with `initialQuery` set and results arriving, `host.querySelector(".search-module form, .search-module input")` is null; also with no query (empty state).
- `test.w3.search.no-provider-select.results-page` — with results rendered, `host.querySelector(".search-module select")` is null; changing the `provider` prop between renders still renders no select.
- `test.w3.search.provider-still-wired` — the `provider` prop is still consumed: seed the cache, render with `provider="duckduckgo"`, re-render with `provider="google"`, and assert the status line names the new provider and the cache was re-keyed (existing `readSearchCache`/`invalidateSearchCache` behavior, asserted through rendered text and cache state, not internals). `webSearch` stays called with `(query, 50)` regardless of the missing select.
- `test.w3.search.rows-presentResults` — with mocked rows containing a duplicate URL, a non-http URL, and a long title/snippet, the rendered rows equal `presentResults(rows)` field-for-field: order, dedupe, clipped title/snippet, host (www stripped); each row shows host, title link, snippet in that order and contains no rank element, no `.engine` chip, and no `.url` line; assert for every layout id in `SEARCH_LAYOUTS`.
- `test.w3.search.one-status-line` — `.search-status` contains exactly one status span; its text includes the result count; `.search-note` is absent; the provider label (when present) lives inside that one span.

New file `src/searchOmnibox.test.tsx` (App level, mounts `<App />` like `src/shell.test.tsx`, with `vi.mock` of the tauri APIs and a partial `vi.mock("../lib/tools")` that spreads the actual module and spies `webSearch`):
- `test.w3.omnibox.submit-opens-results` — set the omnibox value and submit the omnibox form; assert the app lands on the search surface, `.search-module` renders, `.results` contains rows built from the mocked rows, the omnibox contains no `.omni-provider` select, and the ProfileMenu still contains its provider select (wiring intact). Also assert the `webSearch` spy was called with the typed query.

Update `src/ui.test.tsx` (only the Search block, lines ~109-151):
- Replace the `.engine` chip assertion (line 116) with row-anatomy assertions matching the new shape; keep the no-input/no-select assertions and the six `data-layout` container assertions as they are; keep the empty-state test (lines 143-151) unchanged.

## Assumptions and dependencies (stated against main d4b4988)
- Merge order is T1 → T2 → T3. Waves 1 and 2 do not touch `Search.tsx` or the omnibox form; Wave 4 (`change.polish.w4.chrome-gets-out.1`) touches `App.tsx` elsewhere (PageHead, bookmarks bar) and its contract explicitly states "omnibox submit opens the list — Wave 3 keeps this". This contract's `App.tsx` footprint is limited to the omnibox form region (plus unused-import cleanup) to minimize merge conflict.
- Wave 5 keeps the search title at 18px and Wave 6 keeps search marks inline — both read `Search.tsx` classes; this contract must not rename the module root (`.search-module`), the results container (`.results`), the status container (`.search-status`), or the per-layout wrappers (`search-cards`, `search-classic`, `search-compact`, `search-magazine`, `search-split`, `search-reader`).
- `src/App.tsx` is shared with Waves 1, 2, 4, 5, 6, 7, 8. Conflicts are resolved at merge time by intent-aware reconciliation (orch-merge-reconciler), never by discarding one side silently.
- The implementation agent is assigned by the orchestrator (default: one implementation agent edits `Search.tsx`/`App.tsx`/`ui.test.tsx`'s Search block; `test-engineer` authors the two new test files) — satisfying the single-ownership invariant for `files`.
- `src/lib/searchView.ts` and `src/lib/searchView.test.ts` already exist and are correct; they are read-only inputs here (no edits expected; if a gap is found, it needs its own contract, not a silent widening).

## Out of scope
- The AI summary section, the empty state copy beyond `.search-note`, recent searches, and the layout switcher (`bb-layouts`) are untouched.
- ProfileMenu and SettingsView provider selects stay; no new provider UI is added anywhere.
- No `src/App.css` edits, no new colors/fonts/shadows/motion values, no registry or spine/ludvig changes, no new pages.
- No remote favicons, thumbnails, or image requests; marks stay inline.
- No emitted-file edits (`runbook/registry.json`, `spine/`, `ludvig/`, `docs/*` derived artifacts stay untouched unless `bun run emit:check` reports drift, in which case run the standard `oujiji:emit -- --write --change change.derived.artifacts.1` flow and note it in the handoff).

## Definition of done
1. Contract `approved` by the orchestrator before any file in `files` is edited.
2. All six test ids exist in the two new test files and pass twice consecutively via `bun x vitest run`; `src/ui.test.tsx` passes with only the Search block updated.
3. Every gate in `success.evidence` is green; no hand-edited emitted files.
4. `release-critic` verifies independently and records a verdict with verbatim command output before status becomes `verified`.
