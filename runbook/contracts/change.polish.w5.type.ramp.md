---
name: change.polish.w5.type.ramp.1
description: Wave 5 type ramp — work surfaces read at 15px, meta at 13px, search title stays 18px; deterministic CSS audit test.
---

# Contract: change.polish.w5.type.ramp.1

```json
{
  "id": "change.polish.w5.type.ramp.1",
  "title": "Apply the 13/15/18 type ramp to work surfaces: body, tables, notes, code, agent, palette rows, tree labels read at 15px (body role) or 13px (meta role); search title stays 18px; no new size",
  "source": "feature.polish.window.finished",
  "status": "approved",
  "owner": "orchestrator",
  "files": [
    "src/App.css",
    "src/typeRamp.test.ts [NEWLY CREATED]"
  ],
  "skills": ["repo-survey", "deterministic-tests", "definition-of-success"],
  "contracts": ["change-contract", "test-contract", "definition-of-success-contract"],
  "tests": [
    "test.polish.w5.typeRamp.bodyRole15",
    "test.polish.w5.typeRamp.metaRole13",
    "test.polish.w5.typeRamp.searchTitleStays18",
    "test.polish.w5.typeRamp.chromeBaseUnchanged",
    "test.polish.w5.typeRamp.rampOnlySizes",
    "test.polish.w5.typeRamp.codeGuttersMatchEditor"
  ],
  "success": {
    "assertions": [
      "Every body-role rule listed below declares 15px in src/App.css (work body, tables, notes, code, palette rows, agent prose)",
      "Every meta-role rule listed below declares 13px (status, hints, notes list meta, tree labels, palette row meta, agent trail/source)",
      ".search-title still declares 600 18px — unchanged",
      "Chrome base body stays 13px; .search-meta, .search-host, .work-board .hint stay 13px; .search-snippet, .result-feature a stay 15px",
      ".ide .cm-gutters font size equals .ide .cm-editor font size (line-number alignment)",
      "No audited rule declares a font size outside {13px, 15px, 18px} — no new size introduced",
      "No Ludvig blob or -- token is added, renamed, or retyped; design/theme.*.ludvig.json and src/assets/design/ are byte-identical",
      "bun x vitest run is green; full gate set below is green; no emitted file hand-edited"
    ],
    "evidence": [
      "bun x vitest run src/typeRamp.test.ts",
      "bun x vitest run",
      "bun x tsc --noEmit",
      "bun x tsc --noEmit -p tsconfig.engine.json",
      "bun x vite build",
      "bun run validate",
      "bun run oujiji",
      "bun run emit:check"
    ]
  }
}
```

## Ownership note: CSS font-size vs type Ludvig blobs

- **This change is NOT a ludvig-contract change.** The Ludvig typography group in `design/theme.*.ludvig.json` declares font *families* only (`--header-font`, `--body-font`, `--code-font`, `--log-font`, `--brand-font`, `--alternative-font`) — there are no size tokens anywhere in the blobs. The 13/15/18 ramp therefore touches only plain CSS in `src/App.css` (a hand-authored source file, not an emitted artifact) and is implemented under this change-contract by the implementing agent; `ludvig-designer` ownership (token audit, `walkTokens`, cross-variant harmony) is not triggered because no `--` key is added, renamed, or retyped and no blob is regenerated.
- **The hard rule that does carry over from Ludvig territory:** no new size tokens, no new font sizes. The ramp is 13/15/18 only — all three already exist in `App.css` at main (`d4b4988`). Introducing any fourth size (e.g. 14px, 13.5px, 12px replacements) fails verification.
- If a size change ever *were* to become a token, it must move through a `token-contract` owned by `ludvig-designer` — out of scope here.

## Role mapping (binding — the builder may not drift from this table)

Rule names below are the exact selectors in `src/App.css` at main `d4b4988` (line numbers are from that revision and are informational only).

### Body role → 15px

| Rule (current name) | Current | Change to |
|---|---|---|
| `.tbl` | `font-size:11px` | `font-size:15px` (`td` inherits) |
| `.notes-editor textarea` | no size (inherits `body` 13px) | add `font-size:15px` |
| `.code-editor` | no size (inherits `body` 13px) | add `font-size:15px` |
| `.ide .cm-editor` | `font:12px/1.65 var(--code-font)` | `font:15px/1.65 var(--code-font)` |
| `.ide .cm-gutters` | `font:12px/1.65 var(--code-font)` | `font:15px/1.65 var(--code-font)` (must match `.cm-editor`) |
| `.pitem` | `font-size:12px` | `font-size:15px` |
| `.agent-answer-text` | `font-size:13.5px` | `font-size:15px` |
| `.agent-question` | `font-size:13px` | `font-size:15px` |
| `.agent-hero p` | `font-size:12.5px` | `font-size:15px` |

### Meta role → 13px

| Rule (current name) | Current | Change to |
|---|---|---|
| `.tbl th` | `font:700 10px` | `13px` (keep weight/case) |
| `.note-snippet` | `font-size:11px` | `font-size:13px` |
| `.notes .tag` | `font-size:9px` | `font-size:13px` |
| `.module .hint,.hintbar` | `font-size:11px` | `font-size:13px` |
| `.module .err` | `font-size:12px` | `font-size:13px` |
| `.search-status` | `font-size:11px` | `font-size:13px` |
| `.search-note` | `font-size:10px` | `font-size:13px` |
| `.search-empty p` | `font-size:12px` | `font-size:13px` |
| `.ide-empty p` | `font-size:12px` | `font-size:13px` |
| `.ide-empty-small` | `font-size:10px` | `font-size:13px` |
| `.ide-file` | `font-size:11px` | `font-size:13px` |
| `.ide-status` | `font:9.5px` | `13px` |
| `.ide-breadcrumb` | `font-size:10.5px` | `font-size:13px` |
| `.tree-item` | `font-size:12.5px` | `font-size:13px` |
| `.tree-item-badge` | `font:10px` | `13px` |
| `.tree-empty` | `font-size:11px` | `font-size:13px` |
| `.pitem .src` | `font-size:9px` | `font-size:13px` |
| `.pfoot` | `font-size:10px` | `font-size:13px` |
| `.agent-thinking` | `font-size:12px` | `font-size:13px` |
| `.agent-error` | `font-size:12px` | `font-size:13px` |
| `.agent-trail summary` | `font-size:11px` | `font-size:13px` |
| `.agent-source span` | `font-size:11px` | `font-size:13px` |
| `.agent-source b` | `font:10px` | `13px` |
| `.agent-source em` | `font:9.5px` | `13px` |
| `.step pre` | `font-size:11px` | `font-size:13px` |
| `.agent-setup` | `font-size:11px` | `font-size:13px` |
| `.agent-settings label` | `font-size:9.5px` | `font-size:13px` |

### Unchanged (pinned — regression guards)

| Rule | Pinned value |
|---|---|
| `.search-title` | `font:600 18px/1.35` — search title stays 18px |
| `.search-meta` | `font-size:13px` |
| `.search-host` | `font-size:13px` |
| `body` | `font:13px/1.5` — chrome base untouched |
| `.work-board .hint` | `font-size:13px` |
| `.search-snippet` | `font:15px/1.45` |
| `.result-feature a` | `font-size:15px` |
| `.ide-empty h3` | `font:600 18px` |

## Scope rules

- **Text roles only.** The ramp applies to text content roles (body prose, tables, notes, code, row labels, meta/status). Buttons, chips that live inside controls, and form inputs keep their current sizes (chrome role): e.g. `.btn`, `.bb-*`, `.a11ybar button`, `.pitem`-adjacent buttons, `.agent-settings input/textarea`, `.agent-composer input`, `.omnibox input`, `.pal input` are all out of scope and must not change.
- **No new size.** After the change, every audited rule above declares only 13px, 15px, or 18px. Line-heights, paddings, and icon sizes (width/height px) are not part of the ramp.
- **No token work.** Do not touch `design/theme.*.ludvig.json`, `design/registry.ludvig.json`, `src/assets/design/`, or any `--` custom property. Do not hand-edit emitted files (`engine/oujiji/out/*`, `spine/`, `ludvig/`, `docs/issues.md`, `docs/todo.md`, `docs/changelog.csv`, `runbook/registry.json`).
- **Written against main `d4b4988`.** Merge order is T1→T2→T3→T4→T5. If an earlier wave renames or deletes an audited rule (e.g. Wave 4 PageHead removal, Wave 3 search-surface rewrite), the builder updates the affected rows of the tables above in the same change and records the rename in this contract body via a follow-up contract id — never a timestamp. A missing selector fails the test unless the table was updated.
- Split/compact search result variants (`.result-compact .url`, `.result-split-item button`, `.search-preview p`) belong to Wave 3's search-surface rewrite and are deliberately out of scope.
- Brain/memory page rules (`.brain-*`, `.memory-*`) are not named by items 20/25 and are out of scope; they are candidates for a follow-up contract if the ramp proves out.

## Deterministic test — `src/typeRamp.test.ts` (new)

Pure fs + regex, no network, no clock, no random values, no order dependence:

- Load `src/App.css` via `new URL('./App.css', import.meta.url)`, strip `/* */` comments once.
- Helper `declarations(selector)` returns the declaration string of the rule block whose selector list contains exactly that selector (escaped, `(^|})selector{...}` match), failing the test if absent.
- Test ids:
  - `test.polish.w5.typeRamp.bodyRole15` — each body-role rule matches `/font(-size)?:15px/` (accepts `font:15px/1.65` shorthand).
  - `test.polish.w5.typeRamp.metaRole13` — each meta-role rule matches `/font(-size)?:13px/`.
  - `test.polish.w5.typeRamp.searchTitleStays18` — `.search-title` declares `18px` and weight `600`.
  - `test.polish.w5.typeRamp.chromeBaseUnchanged` — `body` declares `13px`; `.search-meta`, `.search-host`, `.work-board .hint` declare `13px`; `.search-snippet`, `.result-feature a` declare `15px`.
  - `test.polish.w5.typeRamp.rampOnlySizes` — for the union of all audited selectors, every `font`/`font-size` px value is in `{13,15,18}`.
  - `test.polish.w5.typeRamp.codeGuttersMatchEditor` — the px size parsed from `.ide .cm-gutters` equals the px size parsed from `.ide .cm-editor`.

## Definition of success

- All assertions above demonstrated with verbatim command output; verification is performed by `release-critic`, never by the author alone.
- Gates (worktree root, Windows WDAC: use `bun x` variants): `bun x vitest run src/typeRamp.test.ts`, `bun x vitest run`, `bun x tsc --noEmit`, `bun x tsc --noEmit -p tsconfig.engine.json`, `bun x vite build`, `bun run validate`, `bun run oujiji`, `bun run emit:check`. No Rust is touched, so `cargo test --lib` is not required.
- Status flow: `draft` → `approved` (orchestrator) → `active` (builder) → `verified` (release-critic verdict with verbatim output).
