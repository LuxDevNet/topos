# Next 20 things that can be done

Derived from the state of `topos` (no_8), the `origin/no5` review, the Kumo review,
and the lux-pack release/install work done so far. Ordered roughly by value/effort.

## Topos — window management & scale (no_8)

1. **Re-verify drag in the real app** — the browser tool showed clicks dispatch and
   no console errors, but post-click state reads were stale. In the running Tauri app,
   drag the titlebar (now a programmatic native drag via `win.startDragging()`), double-click
   it to maximize, and check the A+/A- scale. Live check: `bun run dev` + `tauri dev`.
2. **Follow up on the font name** — the new `bricolage` preset uses the "Bricolage Groescentes"-style
   spelling (per `type.ludvig.json`); confirm the Google Fonts family name (`fonts.google.com`) and
   align `index.html` + `type.ludvig.json` to the verified name.
3. **Adopt the no5 branch — widgets** — the `topos:place-widget` event + `WidgetBoard`
   (from `extensions/kumo`-style overlay? no — from the no5 branch diff) can be wired in:
   place search-result widgets, drag/resize, focus highlight. Copy `runbook/changes/change.shell.window.management.2.json`-style contracts.
4. **Adopt the no5 branch — search page rework** — `src/lib/searchView.ts` (dedupe/clip/host),
   60 s per-(provider, instance, query) cache, tokenized shadows/radii from `theme.chrome.json`.
5. **Adopt the no5 branch — design system** — saturation/opacity knobs in `applyDesign`,
   `applyChrome`/`paintSolid`, `theme.hc.json` high-contrast palette, `type.ludvig.json` font presets.
6. **Adopt the no5 branch — redundant HC paths** — no5 keeps both the body `hc` class AND
   `applyContrast()`; pick one and wire `--density/--contrast/--intensity/--edges` (declared but unused).
7. **Adopt the no5 branch — `data-tauri-drag-region="deep"` on `.app-frame`** — dragging the whole
   browser area may fight text selection/clicks; test in the live app and drop it if unwanted.
8. **Topos — edge resize handles** — added (`win-edges` strips); verify live: drag the left/right/bottom edges.
9. **Topos — double-click maximize** — done on no_8; n/a for no5 adoption.
10. **Topos — keyboard scale check** — A+/A- works; could add Ctrl+Plus/Minus scale via the A11Y bar? (product decision).

## Topos — extension system

11. **Register Kumo as an Ethos/menu extension** — `extensions/kumo` is installed as a package;
    optionally add a plugin manifest so it appears in the Extensions UI (`addManifestFromRaw`)
    or grant `widget.focus`-style capabilities for its tools.
12. **Kumo extension wiring in Topos** — the extension package has `plugin.js`/craw hooks; Topos
    could surface "place widget"-style actions via `topos:plugin-action` from the palettes.
13. **Topos — `win.startDragging` during startup?** — no.

## Kumo

14. **Kumo live run on Topos** — `bun run kumo interact http://localhost:1420 --headed --seed demo` — see
    what the trace looks like for the Topos page; the trace is static — consider driving real
    clicks via the `browser` tool instead (Topos buttons verified live).
15. **Kumo — `interact` should report whether it used a browser** — `runInteractCommand` currently
    builds a static trace; add an honest `"headless": true/false` or "browser": null note so
    "live" claims are truthful.
16. **Kumo — expose `startDragging` in traces** — trace event for window drag start (uses the
    already-shipped API).

## lux-pack

17. **lux-pack — full `lux-pack` install** — done for all pools? — 223 skills installed.
    Check ID collisions resolved and `windows-startup-audit` coexistence.
18. **lux-pack — opencode.jsonc `skills` config** — instead of copying, register lux-pack
    pool dirs via `skills: [...]` entries (supported by OpenCode); alternative to copies.
19. **lux-pack — `comp-pack-janitor` / `comp-stack-gel`** — use these skills now: `comp-pack-janitor`
    audits marketplace/manifests/index structure; `comp-stack-gel` validates whether the lux-pack
    root is portable — run both.
20. **lux-pack — release lifecycle** — the `launch` pool: `launch-github-release` (generate the new
    GitHub release), `launch-release-verify`, `launch-lessons` cycle; the `lessons` pool:
    intake→promote→verify flow on the new branch; `dev` pool: `dev-index-catalog` (index pipeline),
    `dev-luxgit` (safe commit workflow) — run through these skills.
21. **lux-pack — re-run the PAUSE-Note resumption** — done: `index.py` + marketplace sync. Also
    re-grep for `remote-ops`/`dev-repoctl` to confirm.

## Cross

22. **Commit lux-pack + topos changes** — both trees are work-in-progress (lux-pack has catalogs
    updated; topos has window-management fix + Kumo extension + branch summary).
23. **Lux-pack — `goov-*` / `team-*` pools** — not requested yet.
24. **Lux-pack — docs** — update `lux-pack-tree.md`/README counts (222 skills now; tree said 222).
