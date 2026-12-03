# Kumo review issues

Read-only review of `Z:\luxdev\dev\003 Tier Three Projects\kumo` (standalone sibling of Topos),
based on reading the package (README, HANDOFF, VERIFICATION, source) — no files under Kumo were modified.
Date: 2026-11-22.

## Issues found

1. **`interact` does not drive a live browser — it only generates a trace.**
   `src/cli/index.ts` `runInteractCommand` builds the trace with `profile.move/click/scroll/type`
   (coordinates + timing from the seeded RNG) and outputs it. No browser session, no event
   dispatch — `interact --headed` is parsed in `src/cli/parse.ts` (`headless` flag) but is
   unused by the executor: `runInteractCommand` receives only `{url, profile, seed}`. The
   README/HANDOFF advertise `--headed`/`--ghost` as movement profiles, but the actual run is
   the same static trace headless or headed. (Evidence: `src/cli/index.ts:108-130`,
   `src/cli/parse.ts:55`, `HANDOFF.md` line 158-164 "`--headed` opts out of headless".)

2. **`doctor` cannot launch or find a browser by design — the usability gap for `interact`.**
   `src/core/browser.ts` `probeBrowser` is a read-only probe (`ECONNREFUSED` when nothing is
   listening on `http://127.0.0.1:9222`). There is no "start a browser" path anywhere. So a
   user running `kumo interact <url>` without an externally started CDP browser always gets a
   static trace and can never exercise live buttons. (Evidence: `src/core/browser.ts:72-90`
   "Never launches a browser"; `VERIFICATION.md` Gate 1 `[missing] browser` line.)

3. **`record --record screencast` produces only a descriptor.**
   `src/cli/index.ts:160-173`: screencast mode writes
   `{ schemaVersion: 1, mode: "screencast", deterministic: false, status: "awaiting-capture",
   mimeCandidates: [...], note: "getDisplayMedia() and MediaRecorder require a real browser
   session; no live capture in fixture mode" }` — no capture happens. (Evidence: `runRecordCommand`.)

4. **`bun run check` is not self-contained (accepted warning W1 in VERIFICATION.md).**
   `scripts/typecheck.ts` selects `../topos/node_modules/typescript/bin/tsc`, and
   `scripts/craw-validate.ts` imports `../../craw/src/plugin.ts`. Without the sibling checkouts
   (or their `node_modules`), `check` fails even though the published tarball has zero
   dependencies and excludes `scripts/`. (Evidence: `VERIFICATION.md:279-285`.)

5. **Mutation-trap expected hashes are runtime-derived (accepted warning W2).**
   `scripts/validate.ts` sets `expected = digest` in normal mode — `[pass] mutation.*` lines
   always pass and don't prove output equals the printed hash; golden pinning was added in
   self-fix iteration 2 and is a reasonable hardening direction. (Evidence: `VERIFICATION.md:287-296`.)

6. **`interact` trace timestamps advance on a virtual clock only** (`VirtualClock.sleep`
   increments `time += ms`) — fine, but means "live run through" in the user-visible sense
   still means the trace, not the DOM.

7. (resolved during review) — `bin/kumo.ts` shebang is `#!/usr/bin/env bun` — correct.

## Live-run note (browser tool review of Topos buttons, 2026-11-22)

Reviewed Topos `http://localhost:1420/` live with the OpenCode browser tool (headless=false):
buttons dispatch (Cycle theme, AA bar, Toggle sidebar card, Open command palette, Pin/release
bottom bar, Back [stays disabled on New Tab], Reload, Home) — no console errors, no visible
crashes. State-level verifications (sidebar expanded state, A+/A- scale, palette open) showed
stale/timing issues on re-snapshot — worth a focused re-run with `browser.wait` between clicks.
