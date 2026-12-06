# Topos Launch Plan — complete fix, upgrade, ship

- **Run:** Launch Management, Laura coordinating. Stage: plan merged → execution waves → installers.
- **Date:** 2026-12-06. **Base:** `main@be56a8c`. **Live fallback:** GitHub release v0.4.2 (latest).
- **Rollback:** branch `rollback/pre-launch-20261206` pinned at base; v0.4.2 stays live until the new release passes every gate. Revert path = revert the wave merge commit, or restore the rollback branch; never rewrite published history.
- **Preservation rule:** do not overwrite quality features or functions. Fix, improve, and trim **only verified, traceable dead code** (named file + zero-call-site proof + contract). Anything not proven dead stays.

## 1. Canonical definitions (merged)

### User-specific
- **Ludvig:** the JSON-based design system and token registry supplying every design value for a project, app, repo, or surface — `ludvig.json` canonical index, `ludvig.yaml` representation, `base/appearance.json` (color/background/gradient/pattern/border/opacity/contrast/effects), `base/typography.json` (families/sizes/weights/line-heights), `base/layout.json` (spacing/padding/sizing/density/positioning/responsive), `base/assets.json` (icons/fonts/images), `animation/interactions.json` + `animation/states.json` (motion values). **Enforcement:** every applicable visual value resolves through Ludvig across built-ins, vertebrae, and extensions; hardcoded values, unconsumed tokens, bypasses, or scaling failures disqualify Topos from launch.
- **Oujiji-engine:** the deterministic readability, quality, and validation engine that inventories files/functions/features/surfaces/commands/tokens/contracts/tests, enforces code readability (comments removed from code files), generates derived documentation from authoritative sources, tracks change against baseline, validates Ludvig/spine/docs/tests/implementation against declared contracts, maps coverage, and blocks release on violation.
- **Spine:** the stateful core of the repo/app initialized by a default configuration and extended through stacked vertebrae — registry, current state, contracts, shared resources (Ludvig values and services within granted authority), vertebrae, recovery configuration, and transfer contracts for reuse across compatible surfaces.
- **Docs:** the compact, agent-readable project record — `index.md` map, `objective.md`, `plan.md`, `todo.md`, `issues.md`, `questions.md`, `changelog.csv`, `archive/stale-documentation.md`, `archive/completed-plans.md` — holding objective, plan, tasks, issues, questions, change history, and archived work.

### Topos
- **Surfaces:** user-facing spaces where Topos displays capabilities and users perform work — Browser/New Tab, Search, History, Bookmarks, Downloads, Notes, Canvas, Code, Agent, Brain, Settings, Design, Extensions — appearing as tabs, panels, overlays, or workspace regions.
- **Interaction:** inputs (keyboard, pointer, touch, gestures), actions (navigate, search, select, drag, resize, pan, zoom, edit, execute), feedback (progress, results, errors, confirmations, status), transitions (open/close/expand/collapse/switch), accessibility (focus, keyboard access, contrast, text scaling, reduced motion), and persistence (settings, workspace restoration, recovery across sessions and updates).
- **Modules (vertebrae):** stackable capabilities connected to the spine through shared configuration and contracts — capability areas (browser, search, history, bookmarks, downloads, notes, canvas, code, agents, memory, policy, design, extensions, tools, adapters), workflow nodes (input, search, browser, computer, API, model, council, code, memory, branch, transform, approval, output), shared resources, and transfer into another compatible surface through its contracts.
- **Extensibility contracts:** versioned rules defining how vertebrae connect to the spine, expose capabilities, and access shared resources — identity (id/name/version/entry), integration (api compatibility, capabilities, surfaces, inputs/outputs, dependencies), authority (requested permissions vs separately granted access), lifecycle (register/install/enable/disable/remove), state (configuration, persistence, migration, recovery), validation (contract checks, compatibility tests, error handling).

### Universal
- **Agents:** model-driven systems that interpret objectives, use tools, and perform work within assigned constraints.
- **Development:** design, implementation, testing, maintenance, and improvement of a system.
- **Skills:** reusable instructions and resources for performing a specific task.
- **Failure:** a defect, regression, contract violation, unmet objective, or inability to operate under expected conditions.

### Reconciliation with current repo layout (Wave A task, not a silent rewrite)
Current truth: `ludvig/ludvig.json` (index with `authority`, `runtimeBlobs`, `themeBlobs`, `tokenGroups`), `ludvig/layout.json`, `spine/spine.yaml|json`, runtime blobs `design/theme.*.ludvig.json` (9 themes: base/styling/typography) + `src/assets/design/theme.*.json` + chrome metrics in `theme.chrome.json`. Wave A publishes a mapping table from the canonical Ludvig file layout above onto these existing authorities and either adopts the canonical paths or records the existing paths as the canonical equivalents in the Ludvig index — one mapping, no duplicate competing registries.

## 2. Non-negotiable launch rules

1. **Ludvig-or-no-launch.** Zero hardcoded visual values outside Ludvig in shipped surfaces; zero unconsumed tokens; density/scale must actually drive layout at any viewport (small window through 4K). Audited mechanically (Wave A gate), not by eye.
2. **No Chromium, no external rendering components in Topos.** The shell renders through platform-native Tauri/Wry views (WebView2 / WKWebView / WebKitGTK / Android WebView). No CEF/Chromium embedding, no third-party UI component libraries for rendering or the engine. Kumo is a standalone agentic browser tool with its **own** engine — a better one, built to Kumo's contracts, not a clone or wrapper of any external renderer; CDP is used only to drive a user-installed browser as an automation target, never as Topos's rendering engine.
3. **Preserve quality.** Every existing quality feature/function stays unless proven dead by traceable evidence (zero call sites + contract amendment + deletion test). Improvements land as additions or fixes, never silent removals.
4. **Contract-first, gated, reviewed every step.** Each wave: change-contract → implement → deterministic tests → independent `release-critic` review → Laura PASS/FAIL/BLOCKED. No wave advances on a FAIL.
5. **Boat.dev is CI/CD.** All workflows run on boat, including `android-apk.yml` (today `ubuntu-22.04` → `boat`, with in-job Android SDK/NDK resolution verified on the boat image instead of assuming `/usr/local/lib/android/sdk`).
6. **Done = installers complete.** The run ends only when new installers for every previously released platform exist, are installed-and-launched smoked, checksummed, and published. Build success alone is never success.

## 3. Release map (previously released platforms — the ship set)

From live v0.4.2 assets (queried 2026-12-06; `package.json`/`tauri.conf.json` still say 0.4.0 — version drift is bug B30):

| Platform | Assets required |
|---|---|
| Windows x64 | `topos_<v>_x64-setup.exe` (NSIS), `topos_<v>_x64_en-US.msi` |
| Windows ARM64 | `topos_<v>_arm64-setup.exe` (NSIS), `topos_<v>_arm64_en-US.msi` |
| Linux x64 | `topos_<v>_amd64.AppImage`, `topos_<v>_amd64.deb` |
| Android | `topos_<v>_aarch64-debug.apk`, `topos_<v>_armv7-debug.apk` |
| All | `SHA256SUMS.txt` covering every asset |

Per-architecture payloads stay independently buildable; nothing is labelled universal until every declared architecture payload is present and selection-proven. Next version must exceed v0.4.2 from a single synced version source.

## 4. Bug register (30, codebase-wide)

1. `applyChrome()` dead code — Ludvig chrome metrics (`--space-*`, `--control-h`, icon/spring tokens) never applied at runtime. (`src/lib/design.ts:132`, zero call sites)
2. 275/297 padding declarations hardcode px, bypassing Ludvig space tokens. (`src/App.css`)
3. `--density` unconsumed: all themes `compact`, CSS uses it 0 times, `themeTokens` skips it. (`src/lib/designCustom.ts:307`)
4. Space scale is static px, underived from density/scale — padding cannot scale. (`theme.chrome.json` metrics)
5. Omnibox prefilled `topos://newtab` with no user input; strip-on-first-keystroke + blur-restore hacks. (`src/App.tsx:345,503,1987`)
6. Tests assert bug 5 as correct. (`src/shell.test.tsx:358,700`)
7. First run seeds 4 tabs without consent. (`src/lib/workspace.ts:41,116`)
8. Previous/dev WebView profile leaks into fresh installs (restored tabs, recents, history/note counts). (`tauri.conf.json` identifier-shared localStorage)
9. No first-run welcome/onboarding empty state; new tab is mostly void. (`src/PageViews.tsx:19`)
10. No `Ctrl+=`/`Ctrl+-`/`Ctrl+0` zoom shortcuts. (`src/App.tsx:1568` handler)
11. Rust `webview_set_zoom` registered with zero TS callers. (`src-tauri/src/lib.rs:792`)
12. No pinch-to-zoom anywhere; UI scale uses non-standard CSS `zoom:` (`src/App.css:25`) — platform portability risk.
13. Page zoom has no state: no per-tab/per-host persistence, no indicator, no reset.
14. Settings live only in ~15 scattered `localStorage` keys; no file-backed versioned profile. (`src/lib/storage.ts:80`, `designCustom.ts:35`)
15. Corrupt storage silently resets to defaults — no backup, no recovery, no signal.
16. Design migration silently mutates values (saturation ×0.75, silent clamps). (`designCustom.ts:42`)
17. No settings export/import/backup/restore anywhere.
18. No in-app updater; updates = manual reinstall, the exact moment localStorage settings strand.
19. Release matrix lies: fixed `runs-on: boat` while steps key off `matrix.platform` GitHub OS names. (`.github/workflows/release.yml:14,41`)
20. Bottom bar clips content (28px peek, `overflow:hidden`, `nowrap` status; crushed status text). (`src/App.css:245,264`)
21. Downloads panel duplicated heading/chrome. (`src/PageViews.tsx:495`, screenshot evidence)
22. Tab titles truncate illegibly with no overflow affordance. (`src/App.css:44`)
23. Ribbon hit targets collapse (38px rail, undefined icon-size token). (`src/App.css:96,100`)
24. Duplicate search inputs (new-tab page + titlebar omnibox); recents lack remove/clear affordances.
25. Gate red at HEAD (`polish.w6.paint.test.ts:183`, 373/374) and no PR/push workflow runs the test suite.
26. Platform parity unverified: child-webview support assumed; iframe fallback degrades frame-blocked sites (`.tsx` Browser fallback; `supportsChildWebviews`).
27. Android shell is degraded by design (iframe + system browser; menus/tray/child webviews desktop-only) with limitations undisclosed in-app. (`README.md:25`)
28. `security.csp: null` — no Content Security Policy on the Tauri shell. (`tauri.conf.json:26`)
29. Installers unsigned (documented SmartScreen friction); no signing decision gate in release flow. (`release.yml` boundaries)
30. Version drift: `package.json`/`tauri.conf.json` 0.4.0 vs live v0.4.2 — no single version source.

## 5. Execution swarm (30–100 agents, same free model, waves + review gates)

Agent counts are per-wave staffing on the identical stealth/free model; every wave closes with an independent `release-critic` review and a Laura verdict before the next wave starts.

- **Wave 0 — Safety (4 agents):** rollback branch + v0.4.2 fallback confirmed; single version source (B30); baseline evidence pack (screenshots at 640px/1280px/4K-class widths, test run, Ludvig audit counts).
- **Wave A — Ludvig enforcement (10 agents):** wire `applyChrome` into the single token-application path (B1); density→numeric derivation feeding `--space-*`/`--control-h` (B3,B4); px→token sweep to zero hardcoded visual values with a mechanical audit gate (B2,B20,B23); canonical-layout mapping table (§1 reconciliation); strict-JSON contract validation for every theme blob (missing sections, unknown keys, background-mode alignment, `styling.--menu == base.--menu`).
- **Wave B — First run & omnibox (8 agents):** empty omnibox on fresh tabs, hack removal, flipped tests (B5,B6); single-tab first run + fresh-profile detection + welcome state (B7,B8,B9,B24); dev/prod profile separation (B8).
- **Wave C — Settings portability (10 agents):** Rust file-backed versioned profile with atomic write + `.bak` (B14); verbatim legacy-key migration with reported (never silent) adjustments (B16); corrupt-storage recovery banner (B15); export/import UI (B17); 0.4.2→next upgrade-porting proof (B18).
- **Wave D — Interaction without Chromium (12 agents):** keyboard zoom ladder + commands (B10); `webview_set_zoom` wiring, per-host persistence, % indicator (B11,B13); pinch (ctrl-wheel + two-pointer) across browser/canvas/graph (B12); replace CSS `zoom:` with standard scaling verified on WebView2/WKWebView/WebKitGTK (B12,B26); Android parity/disclosure pass (B27); CSP scoping (B28).
- **Wave E — Kumo standalone engine (12 agents):** Kumo-owned deterministic composition registry, metadata resolution, still/frames/render pipeline, ffmpeg encode + ffprobe verification, `doctor` capability report — exposed identically on CLI/agent/MCP/Craw surfaces; zero external renderer dependencies; default tests stay process-free, live proof runs on boat.
- **Wave F — Boat CI/CD & installers (10 agents):** `android-apk.yml` → `runs-on: boat` with verified SDK/NDK resolution (B19); release matrix made honest (variant descriptors only, in-job OS detection); PR gate workflow on boat running the full check set (B25); signing decision gate (B29); build all 8 platform assets + checksums; per-platform install-and-launch smoke incl. settings-porting probe from a 0.4.2 profile; publish GitHub release as Latest only after Laura PASS.

Total staffed agent-runs: 66 (within the approved 30–100), waves sequential, reviews independent.

## 6. Forward test plan (yesterday, today, tomorrow)

- **Yesterday:** flipped/added tests for every B-item above (fresh-profile, chrome-token application, density scaling, hardcoded-padding audit, omnibox-empty, zoom ladder/page/pinch, migration verbatimness, corrupt recovery, boat workflow contract).
- **Today:** visual goldens at small/standard/4K-class widths on Windows/Linux/Android; upgrade-porting smoke (seed 0.4.2 profile → launch next → settings/tabs/notes intact); per-platform installer boot smokes; Kumo deterministic render/still byte-identity + ffprobe refusal matrix.
- **Tomorrow:** scalability probes — workspace restore with large tab/history sets (500-entry history cap behavior), canvas node-count stress within D5 limits, Ludvig audit run in CI on every PR so new hardcoded values fail instantly, schema-migration fixtures for future profile versions.

## 7. Completion definition

Laura returns PASS only when: all 30 bugs closed or explicitly carried with owner + contract; Ludvig audit = zero hardcoded/unconsumed violations; full gate set green (`test`, `validate`, `build`, `oujiji`, `emit:check`, `test:validate`, `cargo test --lib`); every §3 asset built on boat, installed, launched, and checksummed; GitHub release published as Latest with `SHA256SUMS.txt` verified against assets. Anything less is FAIL or BLOCKED, stated plainly.

## 8. Known pipeline caveats

- Launch-plugin local config files (`config/trigger-policy.json`, `config/agent-roster.json`, lessons skill) are not present in the installed skill folder; this run proceeded on repo contracts (`runbook/`, `ciWorkflows.test.ts`, release records) — recorded here so the gap is traceable, not hidden.
- This plan merge does not itself ship installers; Wave F completion is the ship gate in §7.
